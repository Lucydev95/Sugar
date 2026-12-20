import ctypes as c
x=c.CDLL('libX11.so.6')
t=c.CDLL('libXtst.so.6')
x.XOpenDisplay.restype=c.c_void_p
display=c.c_void_p(x.XOpenDisplay(None))
for key in [37,50,58]:t.XTestFakeKeyEvent(display,key,1,1)
for key in [58,50,37]:t.XTestFakeKeyEvent(display,key,0,1)
x.XSync(display,False)
