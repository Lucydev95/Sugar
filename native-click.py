"""Inject real pointer events only on the isolated Xvfb desktop used for this test."""
import ctypes as c
import sys

x = c.CDLL("libX11.so.6")
xt = c.CDLL("libXtst.so.6")
x.XOpenDisplay.restype = c.c_void_p
display = c.c_void_p(x.XOpenDisplay(None))
assert display.value
assert xt.XTestFakeMotionEvent(display, -1, int(sys.argv[1]), int(sys.argv[2]), 0)
for pressed in [1, 0]:
    assert xt.XTestFakeButtonEvent(display, 1, pressed, 30)
x.XSync(display, 0)
x.XCloseDisplay(display)
