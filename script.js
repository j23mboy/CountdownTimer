const form = document.getElementById("timer-form");
const secondsInput = document.getElementById("seconds-input");
const startButton = document.getElementById("start-button");
const pauseButton = document.getElementById("pause-button");
const stopButton = document.getElementById("stop-button");
const resetButton = document.getElementById("reset-button");
const statusText = document.getElementById("status-text");
const timeDisplay = document.getElementById("time-display");
const messageText = document.getElementById("message-text");
const errorMessage = document.getElementById("error-message");
const displayPanel = document.querySelector(".display-panel");
const presetButtons = document.querySelectorAll("[data-shortcut-seconds]");
const screenReaderAnnouncement = document.getElementById("screen-reader-announcement");

const STATUS = {
    idle: "待機中",
    running: "倒數中",
    paused: "已暫停",
    finished: "時間到"
};

let timerId = null;
let currentState = "idle";
let initialSeconds = 0;
let remainingSeconds = 0;
let targetTimestamp = 0;

function announce(message, priority = "polite") {
    screenReaderAnnouncement.setAttribute("aria-live", priority);
    screenReaderAnnouncement.textContent = "";

    window.setTimeout(() => {
        screenReaderAnnouncement.textContent = message;
    }, 10);
}

function formatTime(totalSeconds) {
    const safeSeconds = Math.max(0, totalSeconds);
    const minutes = Math.floor(safeSeconds / 60);
    const seconds = safeSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function showError(message) {
    errorMessage.hidden = false;
    errorMessage.textContent = message;
    secondsInput.setAttribute("aria-invalid", "true");
    announce(message, "assertive");
}

function clearError() {
    errorMessage.hidden = true;
    errorMessage.textContent = "";
    secondsInput.removeAttribute("aria-invalid");
}

function updateDisplay() {
    timeDisplay.textContent = formatTime(remainingSeconds);
    statusText.textContent = STATUS[currentState];

    displayPanel.classList.toggle("warning", remainingSeconds > 0 && remainingSeconds <= 10 && currentState === "running");
    displayPanel.classList.toggle("finished", currentState === "finished");

    pauseButton.disabled = currentState !== "running";
    stopButton.disabled = currentState !== "running" && currentState !== "paused";
}

function setMessage(message) {
    messageText.textContent = message;
    announce(message, currentState === "finished" ? "assertive" : "polite");
}

function stopTicking() {
    if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
    }
}

function isTypingTarget(target) {
    return target instanceof HTMLElement && (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
    );
}

function validateInput(rawValue) {
    if (rawValue.trim() === "") {
        return { valid: false, message: "請先輸入倒數秒數。" };
    }

    const parsed = Number(rawValue);

    if (!Number.isInteger(parsed) || parsed <= 0) {
        return { valid: false, message: "秒數必須是大於 0 的整數。" };
    }

    return { valid: true, value: parsed };
}

function playAlertTone() {
    const audioContextClass = window.AudioContext || window.webkitAudioContext;

    if (!audioContextClass) {
        setMessage("時間到。此瀏覽器不支援自動提示音，請查看畫面提示。");
        return;
    }

    try {
        const audioContext = new audioContextClass();
        const now = audioContext.currentTime;

        [0, 0.3, 0.6].forEach((offset) => {
            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();

            oscillator.type = "square";
            oscillator.frequency.value = 1320;

            gainNode.gain.setValueAtTime(0.0001, now + offset);
            gainNode.gain.exponentialRampToValueAtTime(0.22, now + offset + 0.01);
            gainNode.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);

            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);
            oscillator.start(now + offset);
            oscillator.stop(now + offset + 0.18);
        });

        window.setTimeout(() => {
            audioContext.close().catch(() => {
                // Ignore close errors from short-lived alert audio.
            });
        }, 2000);
    } catch {
        setMessage("時間到。提示音無法播放，請查看畫面提示。");
    }
}

function finishCountdown() {
    stopTicking();
    remainingSeconds = 0;
    currentState = "finished";
    setMessage("倒數結束，請進行下一個動作。\n時間到！");
    updateDisplay();
    playAlertTone();
}

function stopCountdown() {
    stopTicking();
    remainingSeconds = 0;
    currentState = "finished";
    setMessage("已停止倒數，時間已直接結束。");
    updateDisplay();
}

function tick() {
    const millisecondsLeft = targetTimestamp - Date.now();
    const nextRemainingSeconds = Math.max(0, Math.ceil(millisecondsLeft / 1000));

    if (nextRemainingSeconds !== remainingSeconds) {
        remainingSeconds = nextRemainingSeconds;
        updateDisplay();
    }

    if (millisecondsLeft <= 0) {
        finishCountdown();
    }
}

function startCountdown(secondsToRun) {
    stopTicking();
    remainingSeconds = secondsToRun;
    targetTimestamp = Date.now() + secondsToRun * 1000;
    currentState = "running";
    setMessage(remainingSeconds <= 10 ? "剩餘時間不多，請注意倒數即將結束。" : "倒數進行中，隨時可按下暫停。" );
    updateDisplay();
    timerId = window.setInterval(tick, 100);
}

function applyPreset(selectedSeconds) {
    if (!Number.isInteger(selectedSeconds) || selectedSeconds <= 0) {
        return;
    }

    clearError();
    stopTicking();
    initialSeconds = selectedSeconds;
    remainingSeconds = selectedSeconds;
    currentState = "idle";
    secondsInput.value = String(selectedSeconds);
    setMessage("已套用快捷時間，可按下開始進行倒數。");
    updateDisplay();
}

function startOrResumeCountdown() {
    clearError();

    if (currentState === "running") {
        return;
    }

    if (currentState === "paused" && remainingSeconds > 0) {
        startCountdown(remainingSeconds);
        return;
    }

    const validation = validateInput(secondsInput.value);

    if (!validation.valid) {
        showError(validation.message);
        currentState = "idle";
        updateDisplay();
        return;
    }

    initialSeconds = validation.value;
    startCountdown(initialSeconds);
}

function pauseCountdown() {
    if (currentState !== "running") {
        return;
    }

    stopTicking();
    currentState = "paused";
    setMessage("倒數已暫停，再按一次開始可繼續。\n目前保留剩餘時間。");
    updateDisplay();
}

function toggleStartPause() {
    if (currentState === "running") {
        pauseCountdown();
        return;
    }

    startOrResumeCountdown();
}

function resetCountdown() {
    stopTicking();
    currentState = "idle";
    remainingSeconds = initialSeconds;
    setMessage(initialSeconds > 0 ? "已重置為初始秒數，可再次開始倒數。" : "請先輸入秒數後再開始倒數。");
    updateDisplay();
}

form.addEventListener("submit", (event) => {
    event.preventDefault();
    startOrResumeCountdown();
});

pauseButton.addEventListener("click", pauseCountdown);

resetButton.addEventListener("click", () => {
    clearError();
    resetCountdown();
});

stopButton.addEventListener("click", () => {
    clearError();

    if (currentState !== "running" && currentState !== "paused") {
        return;
    }

    stopCountdown();
});

presetButtons.forEach((button) => {
    button.addEventListener("click", () => {
        applyPreset(Number(button.dataset.shortcutSeconds));
    });
});

document.addEventListener("keydown", (event) => {
    if (event.altKey) {
        const shortcutSeconds = {
            Digit1: 30,
            Digit2: 60,
            Digit3: 300
        }[event.code];

        if (shortcutSeconds) {
            event.preventDefault();
            applyPreset(shortcutSeconds);
        }

        return;
    }

    if (event.ctrlKey || event.metaKey) {
        return;
    }

    if (event.code === "Space" && !isTypingTarget(event.target)) {
        event.preventDefault();
        toggleStartPause();
        return;
    }

    if (isTypingTarget(event.target)) {
        return;
    }

    if (event.key === "s" || event.key === "S") {
        event.preventDefault();

        if (currentState === "running" || currentState === "paused") {
            clearError();
            stopCountdown();
        }

        return;
    }

    if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        clearError();
        resetCountdown();
    }
});

secondsInput.addEventListener("input", () => {
    clearError();

    if (currentState === "running") {
        return;
    }

    const validation = validateInput(secondsInput.value);

    if (!validation.valid) {
        if (secondsInput.value.trim() === "") {
            initialSeconds = 0;
            remainingSeconds = 0;
            currentState = "idle";
            setMessage("請先輸入秒數後再開始倒數。");
            updateDisplay();
        }
        return;
    }

    initialSeconds = validation.value;
    remainingSeconds = validation.value;
    currentState = "idle";
    setMessage("設定已更新，可按下開始進行倒數。");
    updateDisplay();
});

updateDisplay();