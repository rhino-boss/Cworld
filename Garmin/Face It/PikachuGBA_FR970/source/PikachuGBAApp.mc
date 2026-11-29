import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

class PikachuGBAApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }
    function onStart(state as Dictionary?) as Void {
    }
    function onStop(state as Dictionary?) as Void {
    }
    function getInitialView() as [Views] or [Views, InputDelegates] {
        return [ new PikachuGBAView() ];
    }
}

function getApp() as PikachuGBAApp {
    return Application.getApp() as PikachuGBAApp;
}
