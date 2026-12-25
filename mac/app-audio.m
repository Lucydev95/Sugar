// The sound of one app, for screen sharing on macOS 14.2 and later. Prints it as
// 48 kHz stereo, 16 bits. Never falls back to the sound of the whole computer.
// Usage: sugar-audio <window number>
#import <AVFAudio/AVFAudio.h>
#import <CoreAudio/AudioHardwareTapping.h>
#import <CoreAudio/CATapDescription.h>
#import <CoreAudio/CoreAudio.h>
#import <CoreGraphics/CoreGraphics.h>
#import <Foundation/Foundation.h>
#import <libproc.h>
#import <stdatomic.h>

// How many frames in a row were completely silent, at 48 kHz.
static atomic_uint quiet;
static atomic_bool heardSome;

// Says which step macOS refused. Sugar ignores this, tests print it.
static bool failed(const char *step, OSStatus status) {
    if (status) fprintf(stderr, "%s: %d\n", step, (int)status);
    return status != 0;
}
static pid_t windowOwner(CGWindowID number) {
    NSArray *list = CFBridgingRelease(
        CGWindowListCopyWindowInfo(kCGWindowListOptionIncludingWindow, number));
    for (NSDictionary *w in list)
        if ([w[(id)kCGWindowNumber] unsignedIntValue] == number)
            return [w[(id)kCGWindowOwnerPID] intValue];
    return 0;
}
static pid_t parentOf(pid_t pid) {
    struct proc_bsdinfo info;
    int n = proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, &info, sizeof info);
    return n == sizeof info ? (pid_t)info.pbi_ppid : 0;
}
static bool belongs(pid_t pid, pid_t target) {
    for (int i = 0; pid > 1 && i < 32; i++, pid = parentOf(pid))
        if (pid == target) return true;
    return false;
}
static AudioObjectPropertyAddress at(AudioObjectPropertySelector what) {
    return (AudioObjectPropertyAddress){what, kAudioObjectPropertyScopeGlobal,
                                        kAudioObjectPropertyElementMain};
}
// The parts of this app that have opened a sound output, in a fixed order.
static NSArray<NSNumber *> *players(pid_t target) {
    AudioObjectPropertyAddress list = at(kAudioHardwarePropertyProcessObjectList);
    UInt32 size = 0;
    if (AudioObjectGetPropertyDataSize(kAudioObjectSystemObject, &list, 0, NULL, &size))
        return @[];
    NSMutableData *data = [NSMutableData dataWithLength:size];
    if (AudioObjectGetPropertyData(kAudioObjectSystemObject, &list, 0, NULL, &size,
                                   data.mutableBytes))
        return @[];
    const AudioObjectID *ids = data.bytes;
    NSMutableArray *found = [NSMutableArray array];
    for (UInt32 i = 0; i < size / sizeof *ids; i++) {
        AudioObjectPropertyAddress owner = at(kAudioProcessPropertyPID);
        pid_t pid = 0;
        UInt32 n = sizeof pid;
        if (!AudioObjectGetPropertyData(ids[i], &owner, 0, NULL, &n, &pid) &&
            belongs(pid, target))
            [found addObject:@(ids[i])];
    }
    return [found sortedArrayUsingSelector:@selector(compare:)];
}
static NSString *speakers(void) {
    AudioObjectPropertyAddress which = at(kAudioHardwarePropertyDefaultOutputDevice);
    AudioObjectID device = 0;
    UInt32 size = sizeof device;
    if (AudioObjectGetPropertyData(kAudioObjectSystemObject, &which, 0, NULL, &size, &device))
        return nil;
    AudioObjectPropertyAddress name = at(kAudioDevicePropertyDeviceUID);
    CFStringRef uid = NULL;
    size = sizeof uid;
    if (AudioObjectGetPropertyData(device, &name, 0, NULL, &size, &uid)) return nil;
    return CFBridgingRelease(uid);
}

API_AVAILABLE(macos(14.2))
@interface Listener : NSObject
@end
@implementation Listener {
    AudioObjectID tap, device;
    AudioDeviceIOProcID reader;
    dispatch_queue_t queue;
}
- (bool)start:(NSArray<NSNumber *> *)apps {
    queue = dispatch_queue_create("sound", DISPATCH_QUEUE_SERIAL);
    CATapDescription *wanted = [[CATapDescription alloc] initStereoMixdownOfProcesses:apps];
    wanted.name = @"SugarChat";
    wanted.privateTap = YES;
    wanted.muteBehavior = CATapUnmuted;
    if (failed("tap", AudioHardwareCreateProcessTap(wanted, &tap))) return false;
    AudioObjectPropertyAddress kind = at(kAudioTapPropertyFormat);
    AudioStreamBasicDescription form;
    UInt32 size = sizeof form;
    if (failed("format", AudioObjectGetPropertyData(tap, &kind, 0, NULL, &size, &form)))
        return false;
    // Only the tap: with the speakers in here, a headset's microphone would come too.
    NSDictionary *setup = @{
        @kAudioAggregateDeviceNameKey : @"SugarChat",
        @kAudioAggregateDeviceUIDKey : NSUUID.UUID.UUIDString,
        @kAudioAggregateDeviceIsPrivateKey : @YES,
        @kAudioAggregateDeviceIsStackedKey : @NO,
        @kAudioAggregateDeviceTapAutoStartKey : @YES,
        @kAudioAggregateDeviceTapListKey : @[ @{
            @kAudioSubTapUIDKey : wanted.UUID.UUIDString,
            @kAudioSubTapDriftCompensationKey : @YES
        } ],
    };
    if (failed("device", AudioHardwareCreateAggregateDevice((__bridge CFDictionaryRef)setup,
                                                            &device)))
        return false;
    AVAudioFormat *from = [[AVAudioFormat alloc] initWithStreamDescription:&form];
    AVAudioFormat *to = [[AVAudioFormat alloc] initWithCommonFormat:AVAudioPCMFormatInt16
                                                         sampleRate:48000
                                                           channels:2
                                                        interleaved:YES];
    AVAudioConverter *converter = [[AVAudioConverter alloc] initFromFormat:from toFormat:to];
    if (!converter) return false;
    OSStatus status = AudioDeviceCreateIOProcIDWithBlock(
        &reader, device, queue,
        ^(const AudioTimeStamp *now, const AudioBufferList *input,
          const AudioTimeStamp *time, AudioBufferList *out, const AudioTimeStamp *later) {
          AVAudioPCMBuffer *heard = [[AVAudioPCMBuffer alloc] initWithPCMFormat:from
                                                              bufferListNoCopy:input
                                                                   deallocator:nil];
          if (!heard.frameLength) return;
          AVAudioFrameCount room = heard.frameLength * 48000 / from.sampleRate + 64;
          AVAudioPCMBuffer *sound = [[AVAudioPCMBuffer alloc] initWithPCMFormat:to
                                                                 frameCapacity:room];
          __block bool given = false;
          [converter convertToBuffer:sound
                               error:nil
                  withInputFromBlock:^(AVAudioPacketCount n, AVAudioConverterInputStatus *s) {
                    *s = given ? AVAudioConverterInputStatus_NoDataNow
                               : AVAudioConverterInputStatus_HaveData;
                    given = true;
                    return (AVAudioBuffer *)heard;
                  }];
          size_t bytes = sound.frameLength * 4;
          const int32_t *frames = (const int32_t *)sound.int16ChannelData[0];
          bool silent = true;
          for (AVAudioFrameCount i = 0; silent && i < sound.frameLength; i++)
              silent = !frames[i];
          if (silent) quiet += sound.frameLength;
          else {
              quiet = 0;
              heardSome = true;
          }
          if (fwrite(sound.int16ChannelData[0], 1, bytes, stdout) != bytes) exit(8);
          fflush(stdout);
        });
    return !failed("reader", status) && !failed("start", AudioDeviceStart(device, reader));
}
- (void)stop {
    if (reader) {
        AudioDeviceStop(device, reader);
        AudioDeviceDestroyIOProcID(device, reader);
    }
    if (device) AudioHardwareDestroyAggregateDevice(device);
    if (tap) AudioHardwareDestroyProcessTap(tap);
    if (queue) dispatch_sync(queue, ^{});
}
@end

int main(int argc, char **argv) {
    if (argc != 2) return 1;
    if (@available(macOS 14.2, *)) {
        CGWindowID window = (CGWindowID)strtoul(argv[1], NULL, 10);
        pid_t target = windowOwner(window), parent = getppid();
        if (target <= 1) return 2;
        Listener *listener = nil;
        NSArray *apps = nil;
        NSString *output = nil;
        int failures = 0;
        unsigned patience = 48000;
        for (;;) {
            @autoreleasepool {
                if (getppid() != parent) return 0;
                if (windowOwner(window) != target) return 6;
                // A game can open its sound late, and headphones come and go.
                NSArray *nowApps = players(target);
                NSString *nowOutput = speakers();
                // On a busy Mac a tap can go silent for good. A new one is heard
                // again. An app that is just quiet is asked less and less often.
                if (atomic_exchange(&heardSome, false)) patience = 48000;
                bool lost = listener && quiet > patience;
                if (lost && patience < 48000 * 30) patience *= 2;
                if (lost || ![nowApps isEqual:apps] ||
                    !(nowOutput == output || [nowOutput isEqual:output])) {
                    [listener stop];
                    listener = nil;
                    apps = nowApps;
                    output = nowOutput;
                    quiet = 0;
                    fprintf(stderr, "%lu playing, output %s\n", apps.count,
                            output.UTF8String ?: "none");
                    if (apps.count && output) {
                        listener = [Listener new];
                        if ([listener start:apps]) failures = 0;
                        else {
                            [listener stop];
                            listener = nil;
                            apps = nil;
                            if (++failures > 4) return 4;
                        }
                    }
                }
            }
            usleep(500000);
        }
    }
    return 3;
}
