// Windows build 20348+ process loopback. No endpoint-wide fallback.
#include <windows.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <fcntl.h>
#include <io.h>
#include <cstdio>
#include <cstdlib>
struct Completion final : IActivateAudioInterfaceCompletionHandler, IAgileObject {
    HANDLE ready = CreateEventW(nullptr, FALSE, FALSE, nullptr);
    IAudioClient *client = nullptr;
    LONG refs=1;
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID id, void **out) override {
        *out = nullptr;
        if (id==__uuidof(IUnknown) || id==__uuidof(IActivateAudioInterfaceCompletionHandler))
            *out=static_cast<IActivateAudioInterfaceCompletionHandler*>(this);
        else if(id==__uuidof(IAgileObject)) *out=static_cast<IAgileObject*>(this);
        else return E_NOINTERFACE;
        AddRef();
        return S_OK;
    }
    ULONG STDMETHODCALLTYPE AddRef() override {return InterlockedIncrement(&refs);}
    ULONG STDMETHODCALLTYPE Release() override {return InterlockedDecrement(&refs);}
    HRESULT STDMETHODCALLTYPE ActivateCompleted(IActivateAudioInterfaceAsyncOperation *op) override {
        IUnknown *obj=nullptr;
        HRESULT status=E_FAIL;
        if(SUCCEEDED(op->GetActivateResult(&status,&obj)) && SUCCEEDED(status) && obj) {
            obj->QueryInterface(IID_PPV_ARGS(&client));
            obj->Release();
        }
        SetEvent(ready);
        return S_OK;
    }
};
int main(int argc,char **argv) {
    if(argc!=2 || FAILED(CoInitializeEx(nullptr,COINIT_MULTITHREADED))) return 1;
    HWND hwnd=(HWND)(uintptr_t)strtoull(argv[1],nullptr,10);
    DWORD pid=0;
    if(!GetWindowThreadProcessId(hwnd,&pid) || !pid) return 2;
    // AUDIOCLIENT_ACTIVATION_PARAMS with INCLUDE_TARGET_PROCESS_TREE
    struct { DWORD type, process, mode; } params={1,pid,0};
    PROPVARIANT arg={};
    arg.vt=VT_BLOB;
    arg.blob={sizeof(params),(BYTE*)&params};
    Completion cb;
    IActivateAudioInterfaceAsyncOperation *op=nullptr;
    auto activate=(decltype(&ActivateAudioInterfaceAsync))GetProcAddress(
        LoadLibraryExW(L"Mmdevapi.dll",nullptr,LOAD_LIBRARY_SEARCH_SYSTEM32),"ActivateAudioInterfaceAsync");
    if(!activate || FAILED(activate(L"VAD\\Process_Loopback",__uuidof(IAudioClient),&arg,&cb,&op))
        || WaitForSingleObject(cb.ready,8000)!=WAIT_OBJECT_0 || !cb.client) return 3;
    WAVEFORMATEX fmt={WAVE_FORMAT_PCM,2,48000,192000,4,16,0};
    if(FAILED(cb.client->Initialize(AUDCLNT_SHAREMODE_SHARED,
        AUDCLNT_STREAMFLAGS_LOOPBACK|AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM,200000,0,&fmt,nullptr))) return 4;
    IAudioCaptureClient *audio=nullptr;
    if(FAILED(cb.client->GetService(IID_PPV_ARGS(&audio))) || FAILED(cb.client->Start())) return 5;
    _setmode(_fileno(stdout),_O_BINARY);
    BYTE silence[4096]={};
    for(;;) {
        DWORD current=0;
        if(!GetWindowThreadProcessId(hwnd,&current)||current!=pid) return 6;
        UINT32 frames=0;
        BYTE *buf=nullptr;
        DWORD flags=0;
        HRESULT hr=audio->GetBuffer(&buf,&frames,&flags,nullptr,nullptr);
        if(FAILED(hr)) return 7;
        if(hr==AUDCLNT_S_BUFFER_EMPTY) {Sleep(4);continue;}
        for(UINT32 i=0;i<frames;i+=1024) {
            size_t n=(frames-i>1024?1024:frames-i)*4;
            if(fwrite((flags&AUDCLNT_BUFFERFLAGS_SILENT)?silence:buf+i*4,1,n,stdout)!=n) return 8;
        }
        fflush(stdout);
        audio->ReleaseBuffer(frames);
    }
}
