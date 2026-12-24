# Independently decode with system libheif + libde265, not the WASM encoder.
import ctypes as C, sys
from PIL import Image, ImageChops, ImageStat
class Error(C.Structure):
    _fields_ = [('code', C.c_int), ('subcode', C.c_int), ('message', C.c_char_p)]
lib = C.CDLL('libheif.so.1')
def fn(name, result, *args):
    f = getattr(lib, name); f.restype = result; f.argtypes = args; return f
P = C.c_void_p
alloc = fn('heif_context_alloc', P)
read = fn('heif_context_read_from_file', Error, P, C.c_char_p, P)
primary = fn('heif_context_get_primary_image_handle', Error, P, C.POINTER(P))
width = fn('heif_image_handle_get_width', C.c_int, P)
height = fn('heif_image_handle_get_height', C.c_int, P)
decode = fn('heif_decode_image', Error, P, C.POINTER(P), C.c_int, C.c_int, P)
plane = fn('heif_image_get_plane_readonly', C.POINTER(C.c_uint8), P, C.c_int, C.POINTER(C.c_int))
release_img = fn('heif_image_release', None, P)
release_handle = fn('heif_image_handle_release', None, P)
free = fn('heif_context_free', None, P)
def check(e):
    if e.code: raise RuntimeError(e.message.decode())
ctx=alloc(); handle=P(); img=P()
try:
    check(read(ctx, sys.argv[1].encode(), None)); check(primary(ctx, C.byref(handle)))
    w,h=width(handle),height(handle)
    expected=Image.open(sys.argv[2]).convert('RGB')
    assert (w,h)==expected.size,(w,h,expected.size)
    # heif_colorspace_RGB = 1, heif_chroma_interleaved_RGB = 10
    check(decode(handle,C.byref(img),1,10,None))
    stride=C.c_int(); data=plane(img,10,C.byref(stride)) # interleaved channel = 10
    assert bool(data) and stride.value >= w*3
    raw=C.string_at(data,stride.value*h)
    actual=Image.frombytes('RGB',(w,h),raw,'raw','RGB',stride.value)
    diff=ImageStat.Stat(ImageChops.difference(actual,expected)).mean
    assert max(diff)<20, diff
    assert max(ImageStat.Stat(actual).stddev)>5, 'decoded image unexpectedly flat'
    print(f'libheif/libde265 decoded RGB {w}x{h}; mean channel error:', diff)
finally:
    if img: release_img(img)
    if handle: release_handle(handle)
    if ctx: free(ctx)
