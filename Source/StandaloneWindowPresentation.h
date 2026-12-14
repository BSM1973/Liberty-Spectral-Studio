#pragma once

#include <JuceHeader.h>
#include <optional>

#if JUCE_WINDOWS
 #ifndef NOMINMAX
  #define NOMINMAX
 #endif
 #include <windows.h>
#endif

namespace liberty
{
/** Controls only the window owned by the Standalone wrapper.

    A plugin editor must never change its DAW's window, even if the host uses a
    JUCE DocumentWindow. The wrapper check is therefore independent of the
    component hierarchy check.
*/
class StandaloneWindowPresentation final
{
public:
    StandaloneWindowPresentation(juce::AudioProcessorEditor& editor, bool isStandalone)
        : owner(editor), standalone(isStandalone) {}

    ~StandaloneWindowPresentation()
    {
       #if JUCE_WINDOWS
        restoreWindowedPresentation(false);
       #endif
    }

    bool isStandalone() const noexcept { return standalone; }
    bool isTransitioning() const noexcept
    {
       #if JUCE_MAC
        return transition.has_value();
       #else
        return false;
       #endif
    }

    bool isFullscreen() const
    {
        if (auto* window = findWindow())
        {
           #if JUCE_WINDOWS
            // JUCE's Windows isFullScreen() means maximised. Our presentation
            // removes the native frame without replacing the WebView2's HWND.
            return windowedPresentation && nativeHandle(*window) == windowedPresentation->handle
                && ::IsWindow(windowedPresentation->handle) != FALSE;
           #else
            return window->isFullScreen();
           #endif
        }
        return false;
    }

    void synchronise()
    {
        if (! standalone) return;

       #if JUCE_MAC
        if (transition)
        {
            const auto now = juce::Time::getMillisecondCounterHiRes();
            // NSWindow animates its transition asynchronously. Keep repeated
            // button/shortcut requests from starting another transition until
            // the peer confirms the requested state and the animation settles.
            if (findWindow() == nullptr || now >= transition->deadline
                || (now >= transition->settledAfter && isFullscreen() == transition->fullscreen))
                transition.reset();
        }
       #endif

       #if JUCE_WINDOWS
        if (windowedPresentation && ! ::IsWindow(windowedPresentation->handle))
            windowedPresentation.reset();
       #endif
    }

    juce::Result setFullscreen(bool enabled)
    {
        if (! standalone)
            return juce::Result::fail("Fullscreen is available in the standalone application only.");

        synchronise();
        auto* window = findWindow();
        if (window == nullptr)
            return juce::Result::fail("The standalone window is not ready.");
       #if JUCE_MAC
        if (transition)
            return transition->fullscreen == enabled ? juce::Result::ok()
                : juce::Result::fail("The fullscreen transition is still in progress.");
       #endif
        if (enabled == isFullscreen()) return juce::Result::ok();

       #if JUCE_WINDOWS
        return enabled ? enterFullscreen(*window) : restoreWindowedPresentation(true);
       #else
        // JUCE 8's macOS peer calls NSWindow toggleFullScreen:, with
        // FullScreenPrimary collection behaviour: this is a native Space.
       #if JUCE_MAC
        const auto now = juce::Time::getMillisecondCounterHiRes();
        transition = Transition { enabled, now + 1000.0, now + 5000.0 };
       #endif
        window->setFullScreen(enabled);
       #endif
        return juce::Result::ok();
    }

private:
    juce::DocumentWindow* findWindow() const
    {
        if (! standalone) return nullptr;
        auto* window = owner.findParentComponentOfClass<juce::DocumentWindow>();
        return window != nullptr && window->isOnDesktop() ? window : nullptr;
    }

   #if JUCE_WINDOWS
    struct WindowedPresentation
    {
        juce::Component::SafePointer<juce::DocumentWindow> window;
        HWND handle;
        WINDOWPLACEMENT placement;
        RECT bounds;
        LONG_PTR style, extendedStyle;
        int titleBarHeight;
    };

    static HWND nativeHandle(juce::DocumentWindow& window)
    {
        auto* peer = window.getPeer();
        return peer != nullptr ? static_cast<HWND>(peer->getNativeHandle()) : nullptr;
    }

    static bool setWindowStyle(HWND handle, int index, LONG_PTR value)
    {
        // A zero previous style is a valid result, not necessarily an error.
        ::SetLastError(ERROR_SUCCESS);
        return ::SetWindowLongPtrW(handle, index, value) != 0 || ::GetLastError() == ERROR_SUCCESS;
    }

    juce::Result enterFullscreen(juce::DocumentWindow& window)
    {
        const auto handle = nativeHandle(window);
        if (handle == nullptr) return juce::Result::fail("The standalone window is not ready.");
        const juce::ScopedThreadDPIAwarenessSetter dpiScope(handle);
        MONITORINFO monitor {};
        monitor.cbSize = sizeof(monitor);
        WINDOWPLACEMENT placement {};
        placement.length = sizeof(placement);
        RECT bounds {};
        if (! ::GetMonitorInfoW(::MonitorFromWindow(handle, MONITOR_DEFAULTTONEAREST), &monitor)
            || ! ::GetWindowPlacement(handle, &placement) || ! ::GetWindowRect(handle, &bounds))
            return juce::Result::fail("Unable to read the standalone window placement.");

        const auto style = ::GetWindowLongPtrW(handle, GWL_STYLE);
        const auto extendedStyle = ::GetWindowLongPtrW(handle, GWL_EXSTYLE);
        windowedPresentation = WindowedPresentation {
            &window, handle, placement, bounds, style, extendedStyle, window.getTitleBarHeight()
        };
        // Do not call setUsingNativeTitleBar/setKioskModeComponent: those may
        // recreate the HWND, leaving WebView2 attached to the destroyed peer.
        window.setTitleBarHeight(0);
        if (::IsZoomed(handle) || ::IsIconic(handle)) ::ShowWindow(handle, SW_SHOWNOACTIVATE);
        const auto frame = static_cast<LONG_PTR>(WS_OVERLAPPEDWINDOW | WS_MINIMIZE | WS_MAXIMIZE);
        const auto edges = static_cast<LONG_PTR>(WS_EX_WINDOWEDGE | WS_EX_CLIENTEDGE | WS_EX_DLGMODALFRAME | WS_EX_STATICEDGE);
        if (! setWindowStyle(handle, GWL_STYLE, (style & ~frame) | WS_POPUP)
            || ! setWindowStyle(handle, GWL_EXSTYLE, extendedStyle & ~edges)
            || ! ::SetWindowPos(handle, HWND_TOP, monitor.rcMonitor.left, monitor.rcMonitor.top,
                monitor.rcMonitor.right - monitor.rcMonitor.left, monitor.rcMonitor.bottom - monitor.rcMonitor.top,
                SWP_FRAMECHANGED | SWP_NOOWNERZORDER | SWP_NOACTIVATE))
        {
            restoreWindowedPresentation(true);
            return juce::Result::fail("Unable to enter fullscreen.");
        }
        window.resized();
        return juce::Result::ok();
    }

    juce::Result restoreWindowedPresentation(bool restoreShowState)
    {
        if (! windowedPresentation) return juce::Result::ok();
        const auto saved = *windowedPresentation;
        windowedPresentation.reset();
        auto* window = saved.window.getComponent();
        if (window == nullptr || nativeHandle(*window) != saved.handle || ! ::IsWindow(saved.handle))
            return juce::Result::ok();
        const juce::ScopedThreadDPIAwarenessSetter dpiScope(saved.handle);
        bool restored = setWindowStyle(saved.handle, GWL_STYLE, saved.style);
        restored = setWindowStyle(saved.handle, GWL_EXSTYLE, saved.extendedStyle) && restored;
        window->setTitleBarHeight(saved.titleBarHeight);
        if (restoreShowState)
        {
            auto placement = saved.placement;
            if (::GetForegroundWindow() != saved.handle && placement.showCmd == SW_SHOWNORMAL)
                placement.showCmd = SW_SHOWNOACTIVATE;
            restored = ::SetWindowPlacement(saved.handle, &placement) != FALSE && restored;
        }
        // The destructor restores bounds without activating or showing a window
        // that is closing. Explicit exits also restore normal/maximised state.
        const auto flags = SWP_FRAMECHANGED | SWP_NOZORDER | SWP_NOOWNERZORDER | SWP_NOACTIVATE
            | (restoreShowState ? SWP_NOMOVE | SWP_NOSIZE : 0);
        restored = ::SetWindowPos(saved.handle, nullptr, saved.bounds.left, saved.bounds.top,
            saved.bounds.right - saved.bounds.left, saved.bounds.bottom - saved.bounds.top, flags) != FALSE && restored;
        window->resized();
        return restored ? juce::Result::ok() : juce::Result::fail("Unable to restore the window placement.");
    }

    std::optional<WindowedPresentation> windowedPresentation;
   #endif
   #if JUCE_MAC
    struct Transition
    {
        bool fullscreen;
        double settledAfter, deadline;
    };
    std::optional<Transition> transition;
   #endif
    juce::AudioProcessorEditor& owner;
    const bool standalone;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(StandaloneWindowPresentation)
};
}
