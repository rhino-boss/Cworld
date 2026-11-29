import Toybox.Activity;
import Toybox.ActivityMonitor;
import Toybox.Application;
import Toybox.Application.Storage;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.Timer;
import Toybox.WatchUi;
import Toybox.Weather;

class PikachuGBAView extends WatchUi.WatchFace {

    private const STATE_WALKING = 0;
    private const STATE_BATTLE = 1;
    private const STATE_VICTORY = 2;
    private const STATE_FAINT = 3;
    private const APPROACH_TICKS = 8;
    private const FAINT_TICKS = 8;
    private const ENCOUNTER_STEPS_MIN = 500;
    private const ENCOUNTER_STEPS_MAX = 1500;
    private const VICTORY_TICKS = 16; // ~4s at 250ms/tick
    private const ATTACK_MSG_TICKS = 5; // ~1.25s dialog hold per attack line
    private const CRIT_FLASH_TICKS = 3;
    private const CRIT_CHANCE_DENOM = 8; // 1-in-8 chance per attack tick

    // The timer runs at 125ms for smooth scrolling; game logic (all the *_TICKS
    // constants above) still advances on every 2nd sub-tick, i.e. 250ms.
    private const SUBTICK_MS = 125;
    private const SUBTICKS_PER_TICK = 2;
    private const NEAR_SCROLL_PX = 5;
    private const FAR_SCROLL_PX = 1;

    private const FONT_HUD = 0;
    private const FONT_STATS = 1;
    private const FONT_BOX = 2;

    // Persistent RPG State
    private var _gameState as Number = STATE_WALKING;
    private var _level as Number = 1;
    private var _exp as Number = 0;
    private var _stepsSinceEncounter as Number = 0;
    private var _lastRecordedSteps as Number = -1;
    private var _encounterThreshold as Number = 1000;

    // Wild Enemy State
    private var _enemyId as Number = 0; // 0:BULBASAUR, 1:CHARMANDER, 2:SQUIRTLE, 3:GASTLY, 4:SNORLAX
    private var _enemyLevel as Number = 5;
    private var _enemyHp as Number = 150;
    private var _enemyMaxHp as Number = 150;
    private var _enemyExpReward as Number = 45;

    // Animation & Sleep State
    private var _isSleeping as Boolean = false;
    private var _animTimer as Timer.Timer?;
    private var _animTick as Number = 0;
    private var _shockFrames as Number = 0;
    private var _approachFrames as Number = 0;
    private var _faintFrames as Number = 0;
    private var _battleMessage as String = "";
    private var _attackMsgFrames as Number = 0;
    private var _critFlashFrames as Number = 0;
    private var _victoryFrames as Number = 0;
    private var _victoryExpGained as Number = 0;
    private var _victoryLeveledUp as Boolean = false;
    private var _victoryNewLevel as Number = 1;

    private var _subTick as Number = 0;
    private var _walkFrame as Number = 0;
    private var _scrollNear as Number = 0;
    private var _scrollFar as Number = 0;

    // Walking screen (v7)
    // index 0 day, 1 dusk, 2 night
    private var _bmpWalkFar as Array<BitmapResource?> = new [3];
    private var _bmpWalkNear as Array<BitmapResource?> = new [3];
    private var _bmpPikaSide as Array<BitmapResource?> = new [4];
    private var _bmpIconHeart as BitmapResource?;
    private var _bmpIconSteps as BitmapResource?;
    private var _bmpIconBatt as BitmapResource?;
    private var _tbDigits as Array<BitmapResource?> = new [11];
    private var _glyphIndex as Dictionary<Char, Number> = {};
    private var _glyphIds as Array<Array<ResourceId> > = [];
    private var _glyphW as Array<Array<Number> > = [];
    private var _glyphY as Array<Array<Number> > = [];
    private var _glyphCache as Dictionary<Number, BitmapResource> = {};

    // Bitmaps
    private var _bmpPikaBack as BitmapResource?;
    private var _bmpBgBattleDay as BitmapResource?;
    private var _bmpBgBattleDusk as BitmapResource?;
    private var _bmpBgBattleNight as BitmapResource?;
    private var _digitBmps as Array<BitmapResource?> = new [11];
    private var _digitBigBmps as Array<BitmapResource?> = new [11];
    private var _letterBmps as Array<BitmapResource?> = new [26];
    private var _smallDigitBmps as Array<BitmapResource?> = new [11];
    private var _bmpExcl as BitmapResource?;
    private var _bmpPlus as BitmapResource?;
    private var _bmpPct as BitmapResource?;
    private var _bmpSlash as BitmapResource?;
    private var _letterDarkBmps as Array<BitmapResource?> = new [26];
    private var _smallDigitDarkBmps as Array<BitmapResource?> = new [11];
    private var _bmpExclDark as BitmapResource?;
    private var _bmpPlusDark as BitmapResource?;
    private var _bmpPctDark as BitmapResource?;
    private var _bmpSlashDark as BitmapResource?;
    private var _bmpBulbasaur as BitmapResource?;
    private var _bmpCharmander as BitmapResource?;
    private var _bmpSquirtle as BitmapResource?;
    private var _bmpGastly as BitmapResource?;
    private var _bmpSnorlax as BitmapResource?;

    function initialize() {
        WatchFace.initialize();
        loadGameState();
    }

    function onLayout(dc as Dc) as Void {
        _bmpWalkFar[0] = WatchUi.loadResource(Rez.Drawables.walk_far) as BitmapResource;
        _bmpWalkNear[0] = WatchUi.loadResource(Rez.Drawables.walk_near) as BitmapResource;
        _bmpWalkFar[1] = WatchUi.loadResource(Rez.Drawables.walk_far_dusk) as BitmapResource;
        _bmpWalkNear[1] = WatchUi.loadResource(Rez.Drawables.walk_near_dusk) as BitmapResource;
        _bmpWalkFar[2] = WatchUi.loadResource(Rez.Drawables.walk_far_night) as BitmapResource;
        _bmpWalkNear[2] = WatchUi.loadResource(Rez.Drawables.walk_near_night) as BitmapResource;
        _bmpPikaSide[0] = WatchUi.loadResource(Rez.Drawables.pika_side_1) as BitmapResource;
        _bmpPikaSide[1] = WatchUi.loadResource(Rez.Drawables.pika_side_2) as BitmapResource;
        _bmpPikaSide[2] = WatchUi.loadResource(Rez.Drawables.pika_side_3) as BitmapResource;
        _bmpPikaSide[3] = WatchUi.loadResource(Rez.Drawables.pika_side_4) as BitmapResource;
        _bmpIconHeart = WatchUi.loadResource(Rez.Drawables.icon_heart) as BitmapResource;
        _bmpIconSteps = WatchUi.loadResource(Rez.Drawables.icon_steps) as BitmapResource;
        _bmpIconBatt = WatchUi.loadResource(Rez.Drawables.icon_battery) as BitmapResource;
        var tbIds = [Rez.Drawables.tb_0, Rez.Drawables.tb_1, Rez.Drawables.tb_2, Rez.Drawables.tb_3,
                     Rez.Drawables.tb_4, Rez.Drawables.tb_5, Rez.Drawables.tb_6, Rez.Drawables.tb_7,
                     Rez.Drawables.tb_8, Rez.Drawables.tb_9, Rez.Drawables.tb_colon];
        for (var t = 0; t < 11; t += 1) {
            _tbDigits[t] = WatchUi.loadResource(tbIds[t]) as BitmapResource;
        }
        var glyphChars = WalkGlyphs.CHARS.toCharArray();
        for (var g = 0; g < glyphChars.size(); g += 1) {
            _glyphIndex[glyphChars[g]] = g;
        }
        _glyphIds = [WalkGlyphs.ids0(), WalkGlyphs.ids1(), WalkGlyphs.ids2()];
        _glyphW = [WalkGlyphs.widths0(), WalkGlyphs.widths1(), WalkGlyphs.widths2()];
        _glyphY = [WalkGlyphs.yoffs0(), WalkGlyphs.yoffs1(), WalkGlyphs.yoffs2()];

        _bmpPikaBack = WatchUi.loadResource(Rez.Drawables.PikaBack) as BitmapResource;
        _bmpBgBattleDay = WatchUi.loadResource(Rez.Drawables.BgBattleDay) as BitmapResource;
        _bmpBgBattleDusk = WatchUi.loadResource(Rez.Drawables.BgBattleDusk) as BitmapResource;
        _bmpBgBattleNight = WatchUi.loadResource(Rez.Drawables.BgBattleNight) as BitmapResource;

        _digitBmps[0] = WatchUi.loadResource(Rez.Drawables.Digit0) as BitmapResource;
        _digitBmps[1] = WatchUi.loadResource(Rez.Drawables.Digit1) as BitmapResource;
        _digitBmps[2] = WatchUi.loadResource(Rez.Drawables.Digit2) as BitmapResource;
        _digitBmps[3] = WatchUi.loadResource(Rez.Drawables.Digit3) as BitmapResource;
        _digitBmps[4] = WatchUi.loadResource(Rez.Drawables.Digit4) as BitmapResource;
        _digitBmps[5] = WatchUi.loadResource(Rez.Drawables.Digit5) as BitmapResource;
        _digitBmps[6] = WatchUi.loadResource(Rez.Drawables.Digit6) as BitmapResource;
        _digitBmps[7] = WatchUi.loadResource(Rez.Drawables.Digit7) as BitmapResource;
        _digitBmps[8] = WatchUi.loadResource(Rez.Drawables.Digit8) as BitmapResource;
        _digitBmps[9] = WatchUi.loadResource(Rez.Drawables.Digit9) as BitmapResource;
        _digitBmps[10] = WatchUi.loadResource(Rez.Drawables.DigitColon) as BitmapResource;
        _digitBigBmps[0] = WatchUi.loadResource(Rez.Drawables.DigitBig0) as BitmapResource;
        _digitBigBmps[1] = WatchUi.loadResource(Rez.Drawables.DigitBig1) as BitmapResource;
        _digitBigBmps[2] = WatchUi.loadResource(Rez.Drawables.DigitBig2) as BitmapResource;
        _digitBigBmps[3] = WatchUi.loadResource(Rez.Drawables.DigitBig3) as BitmapResource;
        _digitBigBmps[4] = WatchUi.loadResource(Rez.Drawables.DigitBig4) as BitmapResource;
        _digitBigBmps[5] = WatchUi.loadResource(Rez.Drawables.DigitBig5) as BitmapResource;
        _digitBigBmps[6] = WatchUi.loadResource(Rez.Drawables.DigitBig6) as BitmapResource;
        _digitBigBmps[7] = WatchUi.loadResource(Rez.Drawables.DigitBig7) as BitmapResource;
        _digitBigBmps[8] = WatchUi.loadResource(Rez.Drawables.DigitBig8) as BitmapResource;
        _digitBigBmps[9] = WatchUi.loadResource(Rez.Drawables.DigitBig9) as BitmapResource;
        _digitBigBmps[10] = WatchUi.loadResource(Rez.Drawables.DigitBigColon) as BitmapResource;
        _letterBmps[0] = WatchUi.loadResource(Rez.Drawables.LetterA) as BitmapResource;
        _letterBmps[1] = WatchUi.loadResource(Rez.Drawables.LetterB) as BitmapResource;
        _letterBmps[2] = WatchUi.loadResource(Rez.Drawables.LetterC) as BitmapResource;
        _letterBmps[3] = WatchUi.loadResource(Rez.Drawables.LetterD) as BitmapResource;
        _letterBmps[4] = WatchUi.loadResource(Rez.Drawables.LetterE) as BitmapResource;
        _letterBmps[5] = WatchUi.loadResource(Rez.Drawables.LetterF) as BitmapResource;
        _letterBmps[6] = WatchUi.loadResource(Rez.Drawables.LetterG) as BitmapResource;
        _letterBmps[7] = WatchUi.loadResource(Rez.Drawables.LetterH) as BitmapResource;
        _letterBmps[8] = WatchUi.loadResource(Rez.Drawables.LetterI) as BitmapResource;
        _letterBmps[9] = WatchUi.loadResource(Rez.Drawables.LetterJ) as BitmapResource;
        _letterBmps[10] = WatchUi.loadResource(Rez.Drawables.LetterK) as BitmapResource;
        _letterBmps[11] = WatchUi.loadResource(Rez.Drawables.LetterL) as BitmapResource;
        _letterBmps[12] = WatchUi.loadResource(Rez.Drawables.LetterM) as BitmapResource;
        _letterBmps[13] = WatchUi.loadResource(Rez.Drawables.LetterN) as BitmapResource;
        _letterBmps[14] = WatchUi.loadResource(Rez.Drawables.LetterO) as BitmapResource;
        _letterBmps[15] = WatchUi.loadResource(Rez.Drawables.LetterP) as BitmapResource;
        _letterBmps[16] = WatchUi.loadResource(Rez.Drawables.LetterQ) as BitmapResource;
        _letterBmps[17] = WatchUi.loadResource(Rez.Drawables.LetterR) as BitmapResource;
        _letterBmps[18] = WatchUi.loadResource(Rez.Drawables.LetterS) as BitmapResource;
        _letterBmps[19] = WatchUi.loadResource(Rez.Drawables.LetterT) as BitmapResource;
        _letterBmps[20] = WatchUi.loadResource(Rez.Drawables.LetterU) as BitmapResource;
        _letterBmps[21] = WatchUi.loadResource(Rez.Drawables.LetterV) as BitmapResource;
        _letterBmps[22] = WatchUi.loadResource(Rez.Drawables.LetterW) as BitmapResource;
        _letterBmps[23] = WatchUi.loadResource(Rez.Drawables.LetterX) as BitmapResource;
        _letterBmps[24] = WatchUi.loadResource(Rez.Drawables.LetterY) as BitmapResource;
        _letterBmps[25] = WatchUi.loadResource(Rez.Drawables.LetterZ) as BitmapResource;
        _smallDigitBmps[0] = WatchUi.loadResource(Rez.Drawables.Small0) as BitmapResource;
        _smallDigitBmps[1] = WatchUi.loadResource(Rez.Drawables.Small1) as BitmapResource;
        _smallDigitBmps[2] = WatchUi.loadResource(Rez.Drawables.Small2) as BitmapResource;
        _smallDigitBmps[3] = WatchUi.loadResource(Rez.Drawables.Small3) as BitmapResource;
        _smallDigitBmps[4] = WatchUi.loadResource(Rez.Drawables.Small4) as BitmapResource;
        _smallDigitBmps[5] = WatchUi.loadResource(Rez.Drawables.Small5) as BitmapResource;
        _smallDigitBmps[6] = WatchUi.loadResource(Rez.Drawables.Small6) as BitmapResource;
        _smallDigitBmps[7] = WatchUi.loadResource(Rez.Drawables.Small7) as BitmapResource;
        _smallDigitBmps[8] = WatchUi.loadResource(Rez.Drawables.Small8) as BitmapResource;
        _smallDigitBmps[9] = WatchUi.loadResource(Rez.Drawables.Small9) as BitmapResource;
        _smallDigitBmps[10] = WatchUi.loadResource(Rez.Drawables.SmallColon) as BitmapResource;
        _bmpExcl = WatchUi.loadResource(Rez.Drawables.SymExcl) as BitmapResource;
        _bmpPlus = WatchUi.loadResource(Rez.Drawables.SymPlus) as BitmapResource;
        _bmpPct = WatchUi.loadResource(Rez.Drawables.SymPct) as BitmapResource;
        _bmpSlash = WatchUi.loadResource(Rez.Drawables.SymSlash) as BitmapResource;
        _letterDarkBmps[0] = WatchUi.loadResource(Rez.Drawables.LetterDA) as BitmapResource;
        _letterDarkBmps[1] = WatchUi.loadResource(Rez.Drawables.LetterDB) as BitmapResource;
        _letterDarkBmps[2] = WatchUi.loadResource(Rez.Drawables.LetterDC) as BitmapResource;
        _letterDarkBmps[3] = WatchUi.loadResource(Rez.Drawables.LetterDD) as BitmapResource;
        _letterDarkBmps[4] = WatchUi.loadResource(Rez.Drawables.LetterDE) as BitmapResource;
        _letterDarkBmps[5] = WatchUi.loadResource(Rez.Drawables.LetterDF) as BitmapResource;
        _letterDarkBmps[6] = WatchUi.loadResource(Rez.Drawables.LetterDG) as BitmapResource;
        _letterDarkBmps[7] = WatchUi.loadResource(Rez.Drawables.LetterDH) as BitmapResource;
        _letterDarkBmps[8] = WatchUi.loadResource(Rez.Drawables.LetterDI) as BitmapResource;
        _letterDarkBmps[9] = WatchUi.loadResource(Rez.Drawables.LetterDJ) as BitmapResource;
        _letterDarkBmps[10] = WatchUi.loadResource(Rez.Drawables.LetterDK) as BitmapResource;
        _letterDarkBmps[11] = WatchUi.loadResource(Rez.Drawables.LetterDL) as BitmapResource;
        _letterDarkBmps[12] = WatchUi.loadResource(Rez.Drawables.LetterDM) as BitmapResource;
        _letterDarkBmps[13] = WatchUi.loadResource(Rez.Drawables.LetterDN) as BitmapResource;
        _letterDarkBmps[14] = WatchUi.loadResource(Rez.Drawables.LetterDO) as BitmapResource;
        _letterDarkBmps[15] = WatchUi.loadResource(Rez.Drawables.LetterDP) as BitmapResource;
        _letterDarkBmps[16] = WatchUi.loadResource(Rez.Drawables.LetterDQ) as BitmapResource;
        _letterDarkBmps[17] = WatchUi.loadResource(Rez.Drawables.LetterDR) as BitmapResource;
        _letterDarkBmps[18] = WatchUi.loadResource(Rez.Drawables.LetterDS) as BitmapResource;
        _letterDarkBmps[19] = WatchUi.loadResource(Rez.Drawables.LetterDT) as BitmapResource;
        _letterDarkBmps[20] = WatchUi.loadResource(Rez.Drawables.LetterDU) as BitmapResource;
        _letterDarkBmps[21] = WatchUi.loadResource(Rez.Drawables.LetterDV) as BitmapResource;
        _letterDarkBmps[22] = WatchUi.loadResource(Rez.Drawables.LetterDW) as BitmapResource;
        _letterDarkBmps[23] = WatchUi.loadResource(Rez.Drawables.LetterDX) as BitmapResource;
        _letterDarkBmps[24] = WatchUi.loadResource(Rez.Drawables.LetterDY) as BitmapResource;
        _letterDarkBmps[25] = WatchUi.loadResource(Rez.Drawables.LetterDZ) as BitmapResource;
        _smallDigitDarkBmps[0] = WatchUi.loadResource(Rez.Drawables.SmallD0) as BitmapResource;
        _smallDigitDarkBmps[1] = WatchUi.loadResource(Rez.Drawables.SmallD1) as BitmapResource;
        _smallDigitDarkBmps[2] = WatchUi.loadResource(Rez.Drawables.SmallD2) as BitmapResource;
        _smallDigitDarkBmps[3] = WatchUi.loadResource(Rez.Drawables.SmallD3) as BitmapResource;
        _smallDigitDarkBmps[4] = WatchUi.loadResource(Rez.Drawables.SmallD4) as BitmapResource;
        _smallDigitDarkBmps[5] = WatchUi.loadResource(Rez.Drawables.SmallD5) as BitmapResource;
        _smallDigitDarkBmps[6] = WatchUi.loadResource(Rez.Drawables.SmallD6) as BitmapResource;
        _smallDigitDarkBmps[7] = WatchUi.loadResource(Rez.Drawables.SmallD7) as BitmapResource;
        _smallDigitDarkBmps[8] = WatchUi.loadResource(Rez.Drawables.SmallD8) as BitmapResource;
        _smallDigitDarkBmps[9] = WatchUi.loadResource(Rez.Drawables.SmallD9) as BitmapResource;
        _smallDigitDarkBmps[10] = WatchUi.loadResource(Rez.Drawables.SmallColonD) as BitmapResource;
        _bmpExclDark = WatchUi.loadResource(Rez.Drawables.SymExclD) as BitmapResource;
        _bmpPlusDark = WatchUi.loadResource(Rez.Drawables.SymPlusD) as BitmapResource;
        _bmpPctDark = WatchUi.loadResource(Rez.Drawables.SymPctD) as BitmapResource;
        _bmpSlashDark = WatchUi.loadResource(Rez.Drawables.SymSlashD) as BitmapResource;
        _bmpBulbasaur = WatchUi.loadResource(Rez.Drawables.EnemyBulbasaur) as BitmapResource;
        _bmpCharmander = WatchUi.loadResource(Rez.Drawables.EnemyCharmander) as BitmapResource;
        _bmpSquirtle = WatchUi.loadResource(Rez.Drawables.EnemySquirtle) as BitmapResource;
        _bmpGastly = WatchUi.loadResource(Rez.Drawables.EnemyGastly) as BitmapResource;
        _bmpSnorlax = WatchUi.loadResource(Rez.Drawables.EnemySnorlax) as BitmapResource;
    }

    function onShow() as Void {
        _isSleeping = false;
        startAnimTimer();
    }

    function onHide() as Void {
        stopAnimTimer();
    }

    function onExitSleep() as Void {
        _isSleeping = false;
        if (_gameState == STATE_BATTLE) {
            _shockFrames = 12;
            _attackMsgFrames = ATTACK_MSG_TICKS;
            _battleMessage = "PIKACHU used THUNDERBOLT!";
        }
        startAnimTimer();
        WatchUi.requestUpdate();
    }

    function onEnterSleep() as Void {
        _isSleeping = true;
        _shockFrames = 0;
        stopAnimTimer();
        WatchUi.requestUpdate();
    }

    private function startAnimTimer() as Void {
        if (_animTimer == null) {
            _animTimer = new Timer.Timer();
            _animTimer.start(method(:onTimerTick), SUBTICK_MS, true);
        }
    }

    private function stopAnimTimer() as Void {
        if (_animTimer != null) {
            _animTimer.stop();
            _animTimer = null;
        }
    }

    function onTimerTick() as Void {
        if (_gameState == STATE_WALKING) {
            _walkFrame = (_walkFrame + 1) % 4;
            _scrollNear = (_scrollNear + NEAR_SCROLL_PX) % 100000;
            _scrollFar = (_scrollFar + FAR_SCROLL_PX) % 100000;
        }
        _subTick = (_subTick + 1) % SUBTICKS_PER_TICK;
        if (_subTick != 0) {
            if (_gameState == STATE_WALKING) {
                WatchUi.requestUpdate();
            }
            return;
        }
        _animTick = (_animTick + 1) % 1000;
        if (_shockFrames > 0) {
            _shockFrames -= 1;
        }
        if (_critFlashFrames > 0) {
            _critFlashFrames -= 1;
        }
        if (_attackMsgFrames > 0) {
            _attackMsgFrames -= 1;
            if (_attackMsgFrames == 0 && _gameState == STATE_BATTLE) {
                _battleMessage = "WILD " + getEnemyName(_enemyId) + " APPEARED!";
            }
        }
        if (_approachFrames > 0) {
            _approachFrames -= 1;
        }
        if (_gameState == STATE_FAINT) {
            _faintFrames -= 1;
            if (_faintFrames <= 0) {
                completeBattleVictory();
            }
        }
        if (_gameState == STATE_VICTORY) {
            _victoryFrames -= 1;
            if (_victoryFrames <= 0) {
                _gameState = STATE_WALKING;
                saveGameState();
            }
        }
        WatchUi.requestUpdate();
    }

    private function loadGameState() as Void {
        var savedState = Storage.getValue("gameState");
        if (savedState != null) { _gameState = savedState as Number; }

        var savedLvl = Storage.getValue("level");
        if (savedLvl != null) { _level = savedLvl as Number; }

        var savedExp = Storage.getValue("exp");
        if (savedExp != null) { _exp = savedExp as Number; }

        var savedSteps = Storage.getValue("stepsSinceEncounter");
        if (savedSteps != null) { _stepsSinceEncounter = savedSteps as Number; }

        var savedLast = Storage.getValue("lastRecordedSteps");
        if (savedLast != null) { _lastRecordedSteps = savedLast as Number; }

        var savedEnemy = Storage.getValue("enemyId");
        if (savedEnemy != null) { _enemyId = savedEnemy as Number; }

        var savedEnemyLvl = Storage.getValue("enemyLevel");
        if (savedEnemyLvl != null) { _enemyLevel = savedEnemyLvl as Number; }

        var savedEnemyHp = Storage.getValue("enemyHp");
        if (savedEnemyHp != null) { _enemyHp = savedEnemyHp as Number; }

        var savedEnemyMax = Storage.getValue("enemyMaxHp");
        if (savedEnemyMax != null) { _enemyMaxHp = savedEnemyMax as Number; }

        var savedReward = Storage.getValue("enemyExpReward");
        if (savedReward != null) { _enemyExpReward = savedReward as Number; }

        var savedThreshold = Storage.getValue("encounterThreshold");
        if (savedThreshold != null) {
            _encounterThreshold = savedThreshold as Number;
        } else {
            _encounterThreshold = randomEncounterThreshold();
        }

        if (_gameState == STATE_BATTLE) {
            _battleMessage = "WILD " + getEnemyName(_enemyId) + " APPEARED!";
        } else if (_gameState == STATE_FAINT) {
            _battleMessage = getEnemyName(_enemyId) + " FAINTED!";
            _faintFrames = 1;
        }
    }

    private function saveGameState() as Void {
        Storage.setValue("gameState", _gameState);
        Storage.setValue("level", _level);
        Storage.setValue("exp", _exp);
        Storage.setValue("stepsSinceEncounter", _stepsSinceEncounter);
        Storage.setValue("lastRecordedSteps", _lastRecordedSteps);
        Storage.setValue("enemyId", _enemyId);
        Storage.setValue("enemyLevel", _enemyLevel);
        Storage.setValue("enemyHp", _enemyHp);
        Storage.setValue("enemyMaxHp", _enemyMaxHp);
        Storage.setValue("enemyExpReward", _enemyExpReward);
        Storage.setValue("encounterThreshold", _encounterThreshold);
    }

    // Pikachu's real Gen1 growth rate is "Medium Fast" (cumulative EXP = level^3).
    // EXP-to-next-level is the cubic's per-level increment (3L^2+3L+1), scaled by
    // a constant so a walking-driven battle economy reaches each level in a
    // realistic number of encounters while keeping the authentic cubic shape.
    private const LEVEL_CURVE_SCALE = 4;

    private function getExpToNextLevel() as Number {
        return LEVEL_CURVE_SCALE * (3 * _level * _level + 3 * _level + 1);
    }

    // Gen1 base HP / BST per wild species, used to scale encounter strength
    // the same way the real games do: HP(L) = floor(2*baseHp*L/100) + L + 10.
    private function getSpeciesBaseHp(id as Number) as Number {
        if (id == 0) { return 45; }  // BULBASAUR
        if (id == 1) { return 39; }  // CHARMANDER
        if (id == 2) { return 44; }  // SQUIRTLE
        if (id == 3) { return 30; }  // GASTLY
        return 160;                  // SNORLAX
    }

    private function getSpeciesBst(id as Number) as Number {
        if (id == 0) { return 253; } // BULBASAUR
        if (id == 1) { return 249; } // CHARMANDER
        if (id == 2) { return 250; } // SQUIRTLE
        if (id == 3) { return 275; } // GASTLY
        return 430;                  // SNORLAX
    }

    // Wild encounter level bands lifted from where/when each species actually
    // appears in Gen1 (early routes for the starters, Lavender Tower for
    // Gastly, the fixed Lv.30 Route 12/16 roadblock for Snorlax).
    private function getEncounterLevel(id as Number, playerLevel as Number) as Number {
        if (id == 0) { return minNum(3 + (playerLevel - 1) / 3, 7); }   // BULBASAUR Lv3-7
        if (id == 1) { return minNum(4 + (playerLevel - 1) / 3, 8); }   // CHARMANDER Lv4-8
        if (id == 2) { return minNum(5 + (playerLevel - 1) / 3, 9); }   // SQUIRTLE Lv5-9
        if (id == 3) { return minNum(15 + (playerLevel - 1) / 2, 40); } // GASTLY Lv15-40
        return maxNum(30, playerLevel + 5);                              // SNORLAX fixed Lv30 roadblock, scales up late game
    }

    private function minNum(a as Number, b as Number) as Number { return (a < b) ? a : b; }
    private function maxNum(a as Number, b as Number) as Number { return (a > b) ? a : b; }

    // HP_SCALE stretches the real (small) Gen1 HP stat into a "steps needed to
    // defeat" range that feels like a proper mini-battle on top of the steps
    // already spent walking into the encounter.
    private const HP_SCALE = 3;

    private function getEncounterMaxHp(id as Number, level as Number) as Number {
        var baseHp = getSpeciesBaseHp(id);
        var hp = (2 * baseHp * level / 100) + level + 10;
        return hp * HP_SCALE;
    }

    // EXP reward proxy follows Gen1's own (baseYield * level) / 7 shape, using
    // each species' base stat total in place of its base experience yield so
    // tougher/rarer Pokémon (Snorlax, Gastly) are worth more than the common
    // early-route encounters.
    private function getEncounterExpReward(id as Number, level as Number) as Number {
        return (getSpeciesBst(id) * level) / 50;
    }

    private function randomEncounterThreshold() as Number {
        return (Math.rand() % (ENCOUNTER_STEPS_MAX - ENCOUNTER_STEPS_MIN + 1)) + ENCOUNTER_STEPS_MIN;
    }

    private function updateRpgProgress(currentSteps as Number, hour as Number, isRaining as Boolean) as Void {
        if (_lastRecordedSteps < 0) {
            _lastRecordedSteps = currentSteps;
            saveGameState();
            return;
        }

        var delta = 0;
        if (currentSteps >= _lastRecordedSteps) {
            delta = currentSteps - _lastRecordedSteps;
        } else {
            delta = currentSteps;
        }

        if (delta <= 0) {
            return;
        }

        _lastRecordedSteps = currentSteps;

        if (_gameState == STATE_WALKING) {
            _stepsSinceEncounter += delta;
            if (_stepsSinceEncounter >= _encounterThreshold) {
                triggerWildEncounter(hour, isRaining);
            }
        } else if (_gameState == STATE_BATTLE) {
            _enemyHp -= delta;
            if (_enemyHp <= 0) {
                startFaintSequence();
            } else {
                triggerAttackTick();
            }
        }

        saveGameState();
    }

    private function triggerWildEncounter(hour as Number, isRaining as Boolean) as Void {
        _gameState = STATE_BATTLE;
        _stepsSinceEncounter = 0;

        var roll = Math.rand() % 100;
        if (roll < 10) {
            _enemyId = 4; // SNORLAX - rare fixed-level roadblock, same odds as before
        } else if (isRaining) {
            _enemyId = 2; // SQUIRTLE
        } else if (hour >= 16 && hour < 19) {
            _enemyId = 1; // CHARMANDER
        } else if (hour >= 19 || hour < 6) {
            _enemyId = 3; // GASTLY
        } else {
            _enemyId = 0; // BULBASAUR
        }

        _enemyLevel = getEncounterLevel(_enemyId, _level);
        _enemyMaxHp = getEncounterMaxHp(_enemyId, _enemyLevel);
        _enemyExpReward = getEncounterExpReward(_enemyId, _enemyLevel);
        _enemyHp = _enemyMaxHp;
        _shockFrames = 12;
        _approachFrames = APPROACH_TICKS;
        _battleMessage = "WILD " + getEnemyName(_enemyId) + " APPEARED!";
    }

    // Fires once per step-damage tick while a battle is still going, giving
    // each burst of walking steps its own GBA-style attack line (with an
    // occasional critical hit) instead of one static message for the whole
    // fight.
    private function triggerAttackTick() as Void {
        var isCrit = (Math.rand() % CRIT_CHANCE_DENOM) == 0;
        _attackMsgFrames = ATTACK_MSG_TICKS;
        if (isCrit) {
            _battleMessage = "CRITICAL HIT!";
            _shockFrames = 6;
            _critFlashFrames = CRIT_FLASH_TICKS;
        } else {
            _battleMessage = "PIKACHU used THUNDERBOLT!";
        }
    }

    private function startFaintSequence() as Void {
        _gameState = STATE_FAINT;
        _faintFrames = FAINT_TICKS;
        _battleMessage = getEnemyName(_enemyId) + " FAINTED!";
    }

    private function completeBattleVictory() as Void {
        _victoryExpGained = _enemyExpReward;
        _exp += _enemyExpReward;
        _victoryLeveledUp = false;
        while (_exp >= getExpToNextLevel()) {
            _exp -= getExpToNextLevel();
            _level += 1;
            _victoryLeveledUp = true;
        }
        _victoryNewLevel = _level;
        _gameState = STATE_VICTORY;
        _victoryFrames = VICTORY_TICKS;
        _stepsSinceEncounter = 0;
        _encounterThreshold = randomEncounterThreshold();
        _shockFrames = 0;
    }

    private function getEnemyName(id as Number) as String {
        if (id == 0) { return "BULBASAUR"; }
        if (id == 1) { return "CHARMANDER"; }
        if (id == 2) { return "SQUIRTLE"; }
        if (id == 3) { return "GASTLY"; }
        return "SNORLAX";
    }

    private function getEnemyBitmap(id as Number) as BitmapResource? {
        if (id == 0) { return _bmpBulbasaur; }
        if (id == 1) { return _bmpCharmander; }
        if (id == 2) { return _bmpSquirtle; }
        if (id == 3) { return _bmpGastly; }
        return _bmpSnorlax;
    }

    function onUpdate(dc as Dc) as Void {
        var width = dc.getWidth();
        var height = dc.getHeight();
        var cx = width / 2;

        // Read System Clock
        var clockTime = System.getClockTime();
        var hour = clockTime.hour;
        var min = clockTime.min;
        var now = Time.now();
        var infoDate = Gregorian.info(now, Time.FORMAT_SHORT);

        // Read Weather
        var tempStr = "22°C";
        var weatherLabel = "SUN";
        var isRaining = false;
        var isCloudy = false;

        if (Toybox has :Weather) {
            var cond = Weather.getCurrentConditions();
            if (cond != null) {
                if (cond.temperature != null) {
                    tempStr = cond.temperature.format("%d") + "°C";
                }
                if (cond.condition != null) {
                    var c = cond.condition;
                    if (c == Weather.CONDITION_RAIN ||
                        c == Weather.CONDITION_LIGHT_RAIN ||
                        c == Weather.CONDITION_HEAVY_RAIN ||
                        c == Weather.CONDITION_SHOWERS ||
                        c == Weather.CONDITION_THUNDERSTORMS ||
                        c == Weather.CONDITION_DRIZZLE) {
                        isRaining = true;
                        weatherLabel = "RAIN";
                    } else if (c == Weather.CONDITION_CLOUDY ||
                               c == Weather.CONDITION_MOSTLY_CLOUDY ||
                               c == Weather.CONDITION_PARTLY_CLOUDY ||
                               c == Weather.CONDITION_FOG) {
                        isCloudy = true;
                        weatherLabel = "CLD";
                    } else if (hour >= 19 || hour < 6) {
                        weatherLabel = "CLR";
                    } else {
                        weatherLabel = "SUN";
                    }
                }
            }
        }

        // Read Activity & Battery
        var actInfo = ActivityMonitor.getInfo();
        var steps = (actInfo != null && actInfo.steps != null) ? actInfo.steps : 0;
        var battery = System.getSystemStats().battery.toNumber();

        var hrStr = "--";
        var currAct = Activity.getActivityInfo();
        if (currAct != null && currAct.currentHeartRate != null) {
            hrStr = currAct.currentHeartRate.format("%d");
        } else if (ActivityMonitor has :getHeartRateHistory) {
            var hrHist = ActivityMonitor.getHeartRateHistory(1, true);
            if (hrHist != null) {
                var sample = hrHist.next();
                if (sample != null && sample.heartRate != ActivityMonitor.INVALID_HR_SAMPLE) {
                    hrStr = sample.heartRate.format("%d");
                }
            }
        }

        updateRpgProgress(steps, hour, isRaining);

        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();

        if (_gameState == STATE_WALKING) {
            drawWalkingMode(dc, width, height, cx, hour, min, infoDate, tempStr, weatherLabel, isRaining, isCloudy, steps, hrStr, battery);
        } else if (_gameState == STATE_VICTORY) {
            drawVictoryMode(dc, width, height, cx, hour, min, isRaining, steps, hrStr, battery);
        } else {
            drawBattleMode(dc, width, height, cx, hour, min, isRaining, steps, hrStr, battery);
            // Strobing white flash on a critical hit, GBA-style. Alternates
            // on/off every tick so the HUD underneath still reads through it.
            if (_critFlashFrames > 0 && (_animTick % 2 == 0)) {
                dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
                dc.fillRectangle(0, 0, width, height);
            }
        }
    }

    // =========================================================================
    // MODE 1: WALKING ADVENTURE VIEW
    // =========================================================================
    private function drawWalkingMode(
        dc as Dc, width as Number, height as Number, cx as Number,
        hour as Number, min as Number, infoDate as Gregorian.Info,
        tempStr as String, weatherLabel as String,
        isRaining as Boolean, isCloudy as Boolean,
        steps as Number, hrStr as String, battery as Number
    ) as Void {
        // Layout constants mirror tools/walk_layout.json, which was measured
        // against the user-approved reference frame.
        // Parallax: far layer (sky/clouds/mountains) above the horizon, near
        // layer (grass/path) below it, each a horizontally seamless tile.
        var period = 0;
        if (hour >= 19 || hour < 6) {
            period = 2;
        } else if (hour >= 16) {
            period = 1;
        }
        drawTiled(dc, _bmpWalkFar[period], 0, _scrollFar);
        drawTiled(dc, _bmpWalkNear[period], 238, _scrollNear);

        drawTopDateTime(dc, hour, min, infoDate);

        // Pikachu walks in place; the ground scrolling under it sells the motion.
        dc.setColor([0x64733E, 0x4F3C32, 0x243043][period], Graphics.COLOR_TRANSPARENT);
        dc.fillEllipse(172, 324, 40, 8);
        var pika = _bmpPikaSide[_isSleeping ? 0 : _walkFrame];
        if (pika != null) {
            dc.drawBitmap(93, 321 - pika.getHeight(), pika);
        }

        // Spacing reproduces the reference at "72 / 8,432步 / 85%"; the row
        // re-centres on the reference's centre (x=232) for other values.
        var statsY = 373;
        var stepsStr = formatThousands(steps) + "步";
        var battStr = battery.format("%d") + "%";
        var hrW = glyphTextWidth(FONT_STATS, hrStr, 1, 6);
        var stepsW = glyphTextWidth(FONT_STATS, stepsStr, 1, 6);
        var battW = glyphTextWidth(FONT_STATS, battStr, 1, 6);
        var total = 25 + 5 + hrW + 23 + 23 + 2 + stepsW + 19 + 27 + 2 + battW;
        var sx = 232 - total / 2;
        if (_bmpIconHeart != null) { dc.drawBitmap(sx, statsY - 1, _bmpIconHeart); }
        sx += 25 + 5;
        drawGlyphText(dc, FONT_STATS, sx, statsY, hrStr, 1, 6);
        sx += hrW + 23;
        if (_bmpIconSteps != null) { dc.drawBitmap(sx, statsY - 1, _bmpIconSteps); }
        sx += 23 + 2;
        drawGlyphText(dc, FONT_STATS, sx, statsY, stepsStr, 1, 6);
        sx += stepsW + 19;
        if (_bmpIconBatt != null) { dc.drawBitmap(sx, statsY + 4, _bmpIconBatt); }
        sx += 27 + 2;
        drawGlyphText(dc, FONT_STATS, sx, statsY, battStr, 1, 6);
    }

    private function glyphTextWidth(font as Number, text as String, gap as Number, space as Number) as Number {
        var chars = text.toCharArray();
        var widths = _glyphW[font];
        var w = 0;
        for (var i = 0; i < chars.size(); i += 1) {
            var idx = glyphIndexFor(chars[i]);
            w += (idx == null ? space : widths[idx]) + gap;
        }
        return (w > 0) ? w - gap : 0;
    }

    // Shared top row for walking and battle: date line above, big clock below.
    private function drawTopDateTime(dc as Dc, hour as Number, min as Number, infoDate as Gregorian.Info) as Void {
        var dateStr = infoDate.month.format("%d") + "/" + infoDate.day.format("%02d") + " " + getDayOfWeekStr(infoDate.day_of_week);
        var dateW = glyphTextWidth(FONT_HUD, dateStr, 2, 9);
        drawGlyphText(dc, FONT_HUD, 227 - dateW / 2, 50, dateStr, 2, 9);
        drawBigTime(dc, 227, 84, hour.format("%02d") + ":" + min.format("%02d"), 2);
    }

    private function drawTiled(dc as Dc, bmp as BitmapResource?, y as Number, offset as Number) as Void {
        if (bmp == null) { return; }
        var w = bmp.getWidth();
        var x = -(offset % w);
        while (x < dc.getWidth()) {
            dc.drawBitmap(x, y, bmp);
            x += w;
        }
    }

    private function drawBigTime(dc as Dc, centerX as Number, topY as Number, timeStr as String, gap as Number) as Void {
        var chars = timeStr.toCharArray();
        var total = 0;
        var i;
        for (i = 0; i < chars.size(); i += 1) {
            var b = _tbDigits[digitIndexForChar(chars[i])];
            if (b != null) { total += b.getWidth() + gap; }
        }
        var x = centerX - (total - gap) / 2;
        for (i = 0; i < chars.size(); i += 1) {
            var b = _tbDigits[digitIndexForChar(chars[i])];
            if (b != null) {
                dc.drawBitmap(x, topY, b);
                x += b.getWidth() + gap;
            }
        }
    }

    private function glyphIndexFor(c as Char) as Number? {
        var idx = _glyphIndex.get(c);
        if (idx == null && c >= 'a' && c <= 'z') {
            idx = _glyphIndex.get(c.toUpper());
        }
        return idx;
    }

    private function glyphBitmap(font as Number, idx as Number) as BitmapResource {
        var key = font * 1000 + idx;
        var cached = _glyphCache.get(key);
        if (cached == null) {
            cached = WatchUi.loadResource(_glyphIds[font][idx]) as BitmapResource;
            _glyphCache[key] = cached;
        }
        return cached;
    }

    private function drawGlyphText(dc as Dc, font as Number, x as Number, topY as Number, text as String, gap as Number, space as Number) as Void {
        var chars = text.toCharArray();
        var widths = _glyphW[font];
        var yoffs = _glyphY[font];
        for (var i = 0; i < chars.size(); i += 1) {
            var idx = glyphIndexFor(chars[i]);
            if (idx == null) {
                x += space + gap;
                continue;
            }
            dc.drawBitmap(x, topY + yoffs[idx], glyphBitmap(font, idx));
            x += widths[idx] + gap;
        }
    }

    private function formatThousands(n as Number) as String {
        var s = n.format("%d");
        var out = "";
        var len = s.length();
        for (var i = 0; i < len; i += 1) {
            if (i > 0 && (len - i) % 3 == 0) { out += ","; }
            out += s.substring(i, i + 1);
        }
        return out;
    }

    // =========================================================================
    // MODE 2: GBA WILD ENCOUNTER BATTLE VIEW
    // =========================================================================
    private function drawBattleMode(
        dc as Dc, width as Number, height as Number, cx as Number,
        hour as Number, min as Number,
        isRaining as Boolean, steps as Number, hrStr as String, battery as Number
    ) as Void {
        var battleBg = _bmpBgBattleDay;
        if (hour >= 19 || hour < 6) {
            battleBg = _bmpBgBattleNight;
        } else if (hour >= 16 && hour < 19) {
            battleBg = _bmpBgBattleDusk;
        }
        if (battleBg != null) {
            dc.drawBitmap(0, 0, battleBg);
        }

        var timeStr = hour.format("%02d") + ":" + min.format("%02d");
        drawPixelTime(dc, cx, 4, timeStr, false);

        var eBoxX = 52;
        var eBoxY = 82;
        var eBoxW = 206;
        var eBoxH = 68;
        drawGbaBox(dc, eBoxX, eBoxY, eBoxW, eBoxH);

        drawPixelText(dc, eBoxX + 10, eBoxY + 4, getEnemyName(_enemyId) + " LV" + _enemyLevel.format("%d"), PIXEL_TEXT_COLOR_DARK, Graphics.TEXT_JUSTIFY_LEFT);

        var eHpRatio = _enemyHp.toFloat() / _enemyMaxHp.toFloat();
        if (eHpRatio < 0.0) { eHpRatio = 0.0; }
        drawHpBar(dc, eBoxX + 10, eBoxY + 40, 182, eHpRatio);

        var enemyBmp = getEnemyBitmap(_enemyId);
        var shakeX = (_shockFrames > 0 && (_animTick % 2 == 1)) ? 6 : 0;
        var enemyY = 112;
        if (_gameState == STATE_FAINT) {
            var faintProgress = 1.0 - (_faintFrames.toFloat() / FAINT_TICKS);
            if (faintProgress > 1.0) { faintProgress = 1.0; }
            enemyY += (faintProgress * 55).toNumber();
        }
        if (enemyBmp != null) {
            dc.drawBitmap(272 + shakeX, enemyY, enemyBmp);
        }

        if (_shockFrames > 0) {
            dc.setColor(0xFFE828, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(4);
            dc.drawLine(318, 85, 304, 130);
            dc.drawLine(304, 130, 330, 136);
            dc.drawLine(330, 136, 310, 185);
            dc.setPenWidth(1);
        }

        // Pikachu walks in from off-screen left to meet the wild Pokémon.
        var approachProgress = 1.0 - (_approachFrames.toFloat() / APPROACH_TICKS);
        if (approachProgress > 1.0) { approachProgress = 1.0; }
        if (approachProgress < 0.0) { approachProgress = 0.0; }
        var pikaStartX = -70;
        var pikaTargetX = 70;
        var pikaX = (pikaStartX + (pikaTargetX - pikaStartX) * approachProgress).toNumber();
        var pikaBobY = (_approachFrames > 0 && (_animTick % 2 == 0)) ? -4 : 0;
        if (_bmpPikaBack != null) {
            dc.drawBitmap(pikaX, 178 + pikaBobY, _bmpPikaBack);
        }

        var pBoxX = 196;
        var pBoxY = 200;
        var pBoxW = 214;
        var pBoxH = 82;
        drawGbaBox(dc, pBoxX, pBoxY, pBoxW, pBoxH);

        drawPixelText(dc, pBoxX + 10, pBoxY + 3, "PIKACHU LV" + _level.format("%d"), PIXEL_TEXT_COLOR_DARK, Graphics.TEXT_JUSTIFY_LEFT);

        var batRatio = battery.toFloat() / 100.0;
        drawHpBar(dc, pBoxX + 10, pBoxY + 34, 190, batRatio);

        drawPixelText(dc, pBoxX + 198, pBoxY + 45, battery.format("%d") + "/100", PIXEL_TEXT_COLOR_DARK, Graphics.TEXT_JUSTIFY_RIGHT);

        var expRatio = _exp.toFloat() / getExpToNextLevel().toFloat();
        if (expRatio > 1.0) { expRatio = 1.0; }
        dc.setColor(0x38A8F8, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(pBoxX + 42, pBoxY + 72, (158 * expRatio).toNumber(), 5);

        var dlgX = 50;
        var dlgY = 288;
        var dlgW = width - 100;
        var dlgH = 74;
        dc.setColor(0xD85838, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(dlgX, dlgY, dlgW, dlgH, 10);
        dc.setColor(0x286878, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(dlgX + 5, dlgY + 5, dlgW - 10, dlgH - 10, 6);

        drawPixelText(dc, cx, dlgY + 8, _battleMessage, PIXEL_TEXT_COLOR_WHITE, Graphics.TEXT_JUSTIFY_CENTER);
        if (_gameState != STATE_FAINT) {
            drawPixelText(dc, cx, dlgY + 38, _enemyHp.format("%d") + " STP TO WIN!", PIXEL_TEXT_COLOR_WHITE, Graphics.TEXT_JUSTIFY_CENTER);
        }

        drawBottomStatsWithIcons(dc, cx, 372, hrStr, steps, battery);
    }

    // =========================================================================
    // MODE 3: VICTORY CELEBRATION VIEW
    // =========================================================================
    private function drawVictoryMode(
        dc as Dc, width as Number, height as Number, cx as Number,
        hour as Number, min as Number,
        isRaining as Boolean, steps as Number, hrStr as String, battery as Number
    ) as Void {
        var victoryBg = _bmpBgBattleDay;
        if (hour >= 19 || hour < 6) {
            victoryBg = _bmpBgBattleNight;
        } else if (hour >= 16 && hour < 19) {
            victoryBg = _bmpBgBattleDusk;
        }
        if (victoryBg != null) {
            dc.drawBitmap(0, 0, victoryBg);
        }

        var timeStr = hour.format("%02d") + ":" + min.format("%02d");
        drawPixelTime(dc, cx, 4, timeStr, false);

        // Sparkle burst (deterministic pseudo-random scatter driven by anim tick)
        dc.setColor(0xFFE838, Graphics.COLOR_TRANSPARENT);
        var sparkleSeed = _victoryFrames * 37;
        for (var i = 0; i < 14; i += 1) {
            var ang = ((sparkleSeed + i * 53) % 360).toFloat() * Math.PI / 180.0;
            var dist = 70 + ((sparkleSeed + i * 29) % 90);
            var sx = (cx + Math.cos(ang) * dist).toNumber();
            var sy = (170 + Math.sin(ang) * dist * 0.7).toNumber();
            dc.fillRectangle(sx, sy, 4, 4);
        }

        if (_bmpPikaBack != null) {
            var hopY = (_animTick % 2 == 0) ? 0 : -10;
            dc.drawBitmap(cx - 48, 150 + hopY, _bmpPikaBack);
        }

        drawOutlinedText(dc, cx, 70, Graphics.FONT_LARGE, "VICTORY!", 0xFFE838, Graphics.TEXT_JUSTIFY_CENTER);
        drawOutlinedText(dc, cx, 250, Graphics.FONT_TINY, "+" + _victoryExpGained.format("%d") + " EXP", Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_CENTER);
        if (_victoryLeveledUp) {
            drawOutlinedText(dc, cx, 284, Graphics.FONT_TINY, "LEVEL UP! Lv." + _victoryNewLevel.format("%d"), 0x78F8A0, Graphics.TEXT_JUSTIFY_CENTER);
        }

        drawBottomStatsWithIcons(dc, cx, 362, hrStr, steps, battery);
    }

    // =========================================================================
    // PIXEL ART HELPERS
    // =========================================================================
    private function drawPixelCloud(dc as Dc, x as Number, y as Number) as Void {
        dc.setColor(0xD8ECFF, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(x, y + 6, 52, 10);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(x + 2, y + 4, 48, 9);
        dc.fillRectangle(x + 10, y - 4, 28, 10);
        dc.fillRectangle(x + 16, y - 8, 16, 6);
    }

    // Dilates then fills a set of rectangles so adjacent blocks merge into one
    // silhouette with a clean 1px black border only on the outer edge,
    // matching the thick-outline pixel-art look used everywhere else.
    private function fillOutlinedBlocks(dc as Dc, color as Number, blocks as Array<Array<Number>>) as Void {
        dc.setColor(0x101010, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < blocks.size(); i += 1) {
            var b = blocks[i];
            dc.fillRectangle(b[0] - 1, b[1] - 1, b[2] + 2, b[3] + 2);
        }
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < blocks.size(); i += 1) {
            var b = blocks[i];
            dc.fillRectangle(b[0], b[1], b[2], b[3]);
        }
    }

    private function drawStatPillBg(dc as Dc, x as Number, y as Number, w as Number, h as Number) as Void {
        dc.setColor(0x383828, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x - 2, y - 2, w + 4, h + 4, (h + 4) / 2);
        dc.setColor(0xF8F8E8, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x, y, w, h, h / 2);
    }

    // Clean capsule-style stat cards (heart rate / steps / battery), matching
    // the big-legible-number + pill-badge layout of reference watch faces.
    private function drawBottomStatsWithIcons(dc as Dc, cx as Number, y as Number, hrStr as String, steps as Number, battery as Number) as Void {
        var pillH = 30;
        var pad = 10;
        var iconGap = 6;
        var gapBetween = 10;
        var textTopOffset = (pillH - 18) / 2;

        var stepsStr = steps.format("%d");
        var battStr = battery.format("%d") + "%";

        var heartIconW = 14;
        var stepsIconW = 12;
        var battIconW = 23;

        var hrPillW = pad * 2 + heartIconW + iconGap + pixelTextWidth(hrStr, PIXEL_TEXT_COLOR_DARK);
        var stepsPillW = pad * 2 + stepsIconW + iconGap + pixelTextWidth(stepsStr, PIXEL_TEXT_COLOR_DARK);
        var battPillW = pad * 2 + battIconW + iconGap + pixelTextWidth(battStr, PIXEL_TEXT_COLOR_DARK);

        var totalW = hrPillW + stepsPillW + battPillW + gapBetween * 2;
        var startX = cx - (totalW / 2);

        // 1. Heart rate pill
        drawStatPillBg(dc, startX, y, hrPillW, pillH);
        var hx = startX + pad;
        var hy = y + (pillH - 13) / 2;
        fillOutlinedBlocks(dc, 0xE03838, [
            [hx + 2, hy, 4, 4],
            [hx + 8, hy, 4, 4],
            [hx, hy + 2, 14, 5],
            [hx + 2, hy + 7, 10, 3],
            [hx + 5, hy + 10, 4, 3]
        ]);
        drawPixelText(dc, hx + heartIconW + iconGap, y + textTopOffset, hrStr, PIXEL_TEXT_COLOR_DARK, Graphics.TEXT_JUSTIFY_LEFT);

        // 2. Steps pill
        var stepsX = startX + hrPillW + gapBetween;
        drawStatPillBg(dc, stepsX, y, stepsPillW, pillH);
        var sx = stepsX + pad;
        var sy = y + (pillH - 16) / 2;
        fillOutlinedBlocks(dc, 0x3878C8, [
            [sx, sy, 5, 8],
            [sx, sy + 10, 5, 3],
            [sx + 7, sy + 3, 5, 8],
            [sx + 7, sy + 13, 5, 3]
        ]);
        drawPixelText(dc, sx + stepsIconW + iconGap, y + textTopOffset, stepsStr, PIXEL_TEXT_COLOR_DARK, Graphics.TEXT_JUSTIFY_LEFT);

        // 3. Battery pill
        var battX = stepsX + stepsPillW + gapBetween;
        drawStatPillBg(dc, battX, y, battPillW, pillH);
        var bx = battX + pad;
        var by = y + (pillH - 15) / 2;
        dc.setColor(0x282818, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(bx - 1, by - 1, 22, 15);
        dc.fillRectangle(bx + 21, by + 2, 3, 7);
        dc.setColor(0xF8F8E8, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(bx, by, 20, 13);
        var batColor = (battery > 50) ? 0x38B850 : ((battery > 20) ? 0xE8A818 : 0xD82828);
        dc.setColor(batColor, Graphics.COLOR_TRANSPARENT);
        var fillW = (16 * battery / 100).toNumber();
        if (fillW < 2 && battery > 0) { fillW = 2; }
        dc.fillRectangle(bx + 2, by + 2, fillW, 9);
        drawPixelText(dc, bx + battIconW + iconGap, y + textTopOffset, battStr, PIXEL_TEXT_COLOR_DARK, Graphics.TEXT_JUSTIFY_LEFT);
    }

    private function drawGbaBox(dc as Dc, x as Number, y as Number, w as Number, h as Number) as Void {
        dc.setColor(0x282828, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x, y, w, h, 8);
        dc.setColor(0xF8F8E8, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x + 3, y + 3, w - 6, h - 6, 6);
        dc.setColor(0x788868, Graphics.COLOR_TRANSPARENT);
        dc.drawRoundedRectangle(x + 5, y + 5, w - 10, h - 10, 4);
    }

    private function drawHpBar(dc as Dc, x as Number, y as Number, w as Number, ratio as Float) as Void {
        dc.setColor(0x383838, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x, y, w, 10, 4);

        var fillColor = 0x38D858;
        if (ratio < 0.25) {
            fillColor = 0xE83828;
        } else if (ratio < 0.5) {
            fillColor = 0xF8C828;
        }

        var fillW = ((w - 4) * ratio).toNumber();
        if (fillW > 0) {
            dc.setColor(fillColor, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(x + 2, y + 2, fillW, 6, 2);
        }
    }

    private function drawOutlinedText(dc as Dc, x as Number, y as Number, font as FontDefinition, text as String, color as Number, justify as Number) as Void {
        dc.setColor(0x181818, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x - 2, y, font, text, justify);
        dc.drawText(x + 2, y, font, text, justify);
        dc.drawText(x, y - 2, font, text, justify);
        dc.drawText(x, y + 2, font, text, justify);
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, font, text, justify);
    }

    // Draws a time string ("HH:MM") using the hand-cut pixel-art digit
    // sprites instead of the system font, centered horizontally on centerX.
    private function drawPixelTime(dc as Dc, centerX as Number, topY as Number, timeStr as String, big as Boolean) as Void {
        var bmps = big ? _digitBigBmps : _digitBmps;
        var chars = timeStr.toCharArray();
        var spacing = big ? 3 : 2;
        var totalWidth = 0;
        var i;
        for (i = 0; i < chars.size(); i += 1) {
            var bmp = bmps[digitIndexForChar(chars[i])];
            if (bmp != null) {
                totalWidth += bmp.getWidth() + spacing;
            }
        }
        totalWidth -= spacing;

        var x = centerX - (totalWidth / 2);
        for (i = 0; i < chars.size(); i += 1) {
            var bmp = bmps[digitIndexForChar(chars[i])];
            if (bmp != null) {
                dc.drawBitmap(x, topY, bmp);
                x += bmp.getWidth() + spacing;
            }
        }
    }

    private function digitIndexForChar(c as Char) as Number {
        if (c == ':') { return 10; }
        return (c.toNumber() - '0'.toNumber());
    }

    private const PIXEL_TEXT_COLOR_WHITE = 0;
    private const PIXEL_TEXT_COLOR_DARK = 1;

    // Looks up the small pixel-art glyph for one character, in either the
    // white (for dark/busy backgrounds) or dark (for the cream status box)
    // palette. Unsupported characters (lowercase, punctuation we didn't cut)
    // fall back to null and are skipped with a blank-space advance.
    private function glyphForChar(c as Char, palette as Number) as BitmapResource? {
        var upper = c;
        if (c >= 'a' && c <= 'z') {
            upper = (c.toNumber() - ('a'.toNumber() - 'A'.toNumber())).toChar();
        }
        if (upper >= 'A' && upper <= 'Z') {
            var idx = upper.toNumber() - 'A'.toNumber();
            return (palette == PIXEL_TEXT_COLOR_DARK) ? _letterDarkBmps[idx] : _letterBmps[idx];
        }
        if (upper >= '0' && upper <= '9') {
            var idx = upper.toNumber() - '0'.toNumber();
            return (palette == PIXEL_TEXT_COLOR_DARK) ? _smallDigitDarkBmps[idx] : _smallDigitBmps[idx];
        }
        if (upper == ':') {
            return (palette == PIXEL_TEXT_COLOR_DARK) ? _smallDigitDarkBmps[10] : _smallDigitBmps[10];
        }
        if (upper == '!') { return (palette == PIXEL_TEXT_COLOR_DARK) ? _bmpExclDark : _bmpExcl; }
        if (upper == '+') { return (palette == PIXEL_TEXT_COLOR_DARK) ? _bmpPlusDark : _bmpPlus; }
        if (upper == '%') { return (palette == PIXEL_TEXT_COLOR_DARK) ? _bmpPctDark : _bmpPct; }
        if (upper == '/') { return (palette == PIXEL_TEXT_COLOR_DARK) ? _bmpSlashDark : _bmpSlash; }
        return null;
    }

    private const PIXEL_SPACE_WIDTH = 8;
    private const PIXEL_GLYPH_SPACING = 2;

    private function pixelTextWidth(text as String, palette as Number) as Number {
        var chars = text.toCharArray();
        var w = 0;
        for (var i = 0; i < chars.size(); i += 1) {
            if (chars[i] == ' ') {
                w += PIXEL_SPACE_WIDTH + PIXEL_GLYPH_SPACING;
            } else {
                var bmp = glyphForChar(chars[i], palette);
                w += (bmp != null ? bmp.getWidth() : PIXEL_SPACE_WIDTH) + PIXEL_GLYPH_SPACING;
            }
        }
        if (w > 0) { w -= PIXEL_GLYPH_SPACING; }
        return w;
    }

    // General-purpose pixel-art text renderer used everywhere the old system
    // font text used to be drawn (status box, date, weather, battle text).
    // justify matches Graphics.TEXT_JUSTIFY_LEFT/CENTER/RIGHT.
    private function drawPixelText(dc as Dc, x as Number, topY as Number, text as String, palette as Number, justify as Number) as Void {
        var totalWidth = pixelTextWidth(text, palette);
        var cx = x;
        if (justify == Graphics.TEXT_JUSTIFY_CENTER) {
            cx = x - (totalWidth / 2);
        } else if (justify == Graphics.TEXT_JUSTIFY_RIGHT) {
            cx = x - totalWidth;
        }

        var chars = text.toCharArray();
        for (var i = 0; i < chars.size(); i += 1) {
            if (chars[i] == ' ') {
                cx += PIXEL_SPACE_WIDTH + PIXEL_GLYPH_SPACING;
            } else {
                var bmp = glyphForChar(chars[i], palette);
                if (bmp != null) {
                    dc.drawBitmap(cx, topY, bmp);
                    cx += bmp.getWidth() + PIXEL_GLYPH_SPACING;
                } else {
                    cx += PIXEL_SPACE_WIDTH + PIXEL_GLYPH_SPACING;
                }
            }
        }
    }

    private function getDayOfWeekStr(dow as Number) as String {
        if (dow == 1) { return "SUN"; }
        if (dow == 2) { return "MON"; }
        if (dow == 3) { return "TUE"; }
        if (dow == 4) { return "WED"; }
        if (dow == 5) { return "THU"; }
        if (dow == 6) { return "FRI"; }
        return "SAT";
    }
}
