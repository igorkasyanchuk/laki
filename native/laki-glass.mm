// Laki Glass (V1): macOS 26's Liquid Glass (NSGlassEffectView) under an app window, in the main process. A Node-API
// addon with no headers of Node's: the few napi_* calls it makes declared here, found in the binary that loads it
// (-undefined dynamic_lookup); napi_register_module_v1, Node's well-known entry. after-pack.cjs builds it with Xcode's
// clang++ into Contents/Resources/native/laki-glass.node when the SDK is macOS 26's or newer; main (index.ts) loads it on
// Darwin 25+ only. NSGlassEffectView is asked for by name (NSClassFromString) and set through key-value coding, so it
// builds with an older SDK and answers { ok: false } on an older macOS, with Reduce transparency on, or with no window.
//   available(): the class is there
//   attach(handle, style): handle, BrowserWindow.getNativeWindowHandle() (its NSView *); style 'clear', 'regular' or
//     'tinted'. One glass view under the window's content view (another attach replaces it), as wide and tall, its
//     corners the window's. { ok: true, cornerRadius } (cornerRadius only when AppKit says it) or { ok: false }
//   detach(handle): the glass view gone (the vibrancy back is main's)
#import <AppKit/AppKit.h>
#import <objc/runtime.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>
#define NAPI_AUTO_LENGTH_ SIZE_MAX

extern "C" {
typedef struct napi_env__ *napi_env;
typedef struct napi_value__ *napi_value;
typedef struct napi_callback_info__ *napi_callback_info;
typedef int napi_status; // napi_ok is 0
typedef napi_value (*napi_callback)(napi_env env, napi_callback_info info);
napi_status napi_get_cb_info(napi_env env, napi_callback_info info, size_t *argc, napi_value *argv, napi_value *self, void **data);
napi_status napi_get_buffer_info(napi_env env, napi_value value, void **data, size_t *length);
napi_status napi_get_value_string_utf8(napi_env env, napi_value value, char *buf, size_t size, size_t *result);
napi_status napi_create_object(napi_env env, napi_value *result);
napi_status napi_get_boolean(napi_env env, bool value, napi_value *result);
napi_status napi_create_double(napi_env env, double value, napi_value *result);
napi_status napi_set_named_property(napi_env env, napi_value object, const char *name, napi_value value);
napi_status napi_create_function(napi_env env, const char *name, size_t length, napi_callback cb, void *data, napi_value *result);
}

static char kGlass; // the window's glass view (an associated object of its NSWindow)
static const CGFloat kRadius = 16; // the glass view's corners when AppKit doesn't say (then none is reported: the page keeps its own)

static napi_value boolOf(napi_env env, bool v) {
  napi_value r;
  napi_get_boolean(env, v, &r);
  return r;
}
static napi_value answer(napi_env env, bool ok, CGFloat radius) {
  napi_value o;
  napi_create_object(env, &o);
  napi_set_named_property(env, o, "ok", boolOf(env, ok));
  if (ok && radius > 0) {
    napi_value r;
    napi_create_double(env, radius, &r);
    napi_set_named_property(env, o, "cornerRadius", r);
  }
  return o;
}
static Class glassClass() { return NSClassFromString(@"NSGlassEffectView"); }
// the NSView * that the handle Buffer holds (its first pointer), and its window
static NSWindow *windowOf(napi_env env, napi_value handle) {
  void *data = nullptr;
  size_t len = 0;
  if (napi_get_buffer_info(env, handle, &data, &len) != 0 || !data || len < sizeof(void *)) return nil;
  NSView *view = (__bridge NSView *)(*(void **)data);
  return [view isKindOfClass:[NSView class]] ? view.window : nil;
}
// the window's corner radius: AppKit's own where it answers (a private getter, asked only if it's there), else 0
static CGFloat radiusOf(NSWindow *win) {
  SEL s = NSSelectorFromString(@"_cornerRadius");
  if (![win respondsToSelector:s]) return 0;
  NSNumber *n = [win valueForKey:@"_cornerRadius"];
  return [n isKindOfClass:[NSNumber class]] && n.doubleValue > 0 ? n.doubleValue : 0;
}
static void drop(NSWindow *win) {
  NSView *old = objc_getAssociatedObject(win, &kGlass);
  [old removeFromSuperview];
  objc_setAssociatedObject(win, &kGlass, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
}

static napi_value available(napi_env env, napi_callback_info) {
  bool on = false;
  if (@available(macOS 26, *)) on = glassClass() != nil;
  return boolOf(env, on);
}

static napi_value attach(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value argv[2];
  if (napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr) != 0 || argc < 1) return answer(env, false, 0);
  char style[16] = "regular";
  if (argc > 1) napi_get_value_string_utf8(env, argv[1], style, sizeof style, nullptr);
  NSWindow *win = windowOf(env, argv[0]);
  Class G = glassClass();
  if (!win || !G || NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency) return answer(env, false, 0);
  if (@available(macOS 26, *)) {
    NSView *content = win.contentView;
    if (!content) return answer(env, false, 0);
    drop(win);
    CGFloat r = radiusOf(win);
    NSView *glass = [[G alloc] initWithFrame:content.bounds];
    glass.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    @try {
      [glass setValue:@(r > 0 ? r : kRadius) forKey:@"cornerRadius"];
      [glass setValue:@(strcmp(style, "clear") == 0 ? 1 : 0) forKey:@"style"]; // NSGlassEffectViewStyleRegular 0, Clear 1
      if (strcmp(style, "tinted") == 0) [glass setValue:[NSColor.controlAccentColor colorWithAlphaComponent:0.18] forKey:@"tintColor"];
    } @catch (NSException *) {
      return answer(env, false, 0); // a macOS whose class has none of these keys
    }
    [content addSubview:glass positioned:NSWindowBelow relativeTo:nil]; // under the web contents
    objc_setAssociatedObject(win, &kGlass, glass, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    return answer(env, true, r);
  }
  return answer(env, false, 0);
}

static napi_value detach(napi_env env, napi_callback_info info) {
  size_t argc = 1;
  napi_value argv[1];
  if (napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr) != 0 || argc < 1) return boolOf(env, false);
  NSWindow *win = windowOf(env, argv[0]);
  if (win) drop(win);
  return boolOf(env, !!win);
}

extern "C" __attribute__((visibility("default"))) napi_value napi_register_module_v1(napi_env env, napi_value exports) {
  const struct { const char *name; napi_callback cb; } fns[] = {{"available", available}, {"attach", attach}, {"detach", detach}};
  for (const auto &f : fns) {
    napi_value fn;
    napi_create_function(env, f.name, NAPI_AUTO_LENGTH_, f.cb, nullptr, &fn);
    napi_set_named_property(env, exports, f.name, fn);
  }
  return exports;
}
