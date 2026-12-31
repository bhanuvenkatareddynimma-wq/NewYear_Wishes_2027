
const welcomeScreen = document.getElementById("welcomeScreen");
const greetingScreen = document.getElementById("greetingScreen");
const nameForm = document.getElementById("nameForm");
const userNameInput = document.getElementById("userName");
const nameError = document.getElementById("nameError");
const displayName = document.getElementById("displayName");
const replayBtn = document.getElementById("replayBtn");
const downloadWishVideoBtn = document.getElementById("downloadWishVideo");
const videoStatus = document.getElementById("videoStatus");
const canvas = document.getElementById("celebrationCanvas");
const ctx = canvas.getContext("2d");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wishMessage = document.querySelector(".wish-message").textContent.trim().replace(/\s+/g, " ");
const videoDuration = 10000;

let particles = [];
let celebrationInterval;

function resizeCanvas() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * ratio;
    canvas.height = window.innerHeight * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

resizeCanvas();
window.addEventListener("resize", resizeCanvas);

class FireworkParticle {
    constructor(x, y, color, angle, speed) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.alpha = 1;
        this.size = Math.random() * 2.2 + 1;
    }

    update() {
        this.vx *= 0.985;
        this.vy = this.vy * 0.985 + 0.025;
        this.x += this.vx;
        this.y += this.vy;
        this.alpha -= 0.012;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = Math.max(this.alpha, 0);
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 12;
        ctx.shadowColor = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

function createFirework(x, y) {
    const colors = ["#f6dea0", "#dfba62", "#63b3ed", "#ffffff", "#e87979", "#8be0c3"];
    const color = colors[Math.floor(Math.random() * colors.length)];
    for (let i = 0; i < 72; i++) {
        const angle = (Math.PI * 2 * i) / 72;
        const speed = Math.random() * 4.8 + 1.8;
        particles.push(new FireworkParticle(x, y, color, angle, speed));
    }
}

function launchRandomFirework() {
    createFirework(
        Math.random() * window.innerWidth,
        Math.random() * window.innerHeight * 0.55 + 70
    );
}

function animate() {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    particles.forEach(particle => {
        particle.update();
        particle.draw();
    });
    particles = particles.filter(particle => particle.alpha > 0);
    requestAnimationFrame(animate);
}

animate();

function updateTimeGreeting() {
    const hour = new Date().getHours();
    let greeting = "Good night";

    if (hour >= 5 && hour < 12) {
        greeting = "Good morning";
    } else if (hour >= 12 && hour < 17) {
        greeting = "Good afternoon";
    } else if (hour >= 17 && hour < 21) {
        greeting = "Good evening";
    }

    document.getElementById("welcomeTitle").textContent = greeting;
}

updateTimeGreeting();

function startCelebration() {
    clearInterval(celebrationInterval);
    if (reduceMotion) return;
    for (let i = 0; i < 3; i++) {
        window.setTimeout(launchRandomFirework, i * 180);
    }
    celebrationInterval = setInterval(launchRandomFirework, 850);
}

function enterCelebration(event) {
    event.preventDefault();
    const name = userNameInput.value.trim();
    if (!name) {
        nameError.textContent = "Please enter your name to continue.";
        userNameInput.focus();
        return;
    }

    nameError.textContent = "";
    displayName.textContent = name;
    welcomeScreen.classList.add("hidden");
    greetingScreen.classList.remove("hidden");
    startCelebration();
}

nameForm.addEventListener("submit", enterCelebration);

userNameInput.addEventListener("input", () => {
    if (nameError.textContent) nameError.textContent = "";
});

replayBtn.addEventListener("click", () => {
    greetingScreen.classList.add("hidden");
    welcomeScreen.classList.remove("hidden");
    userNameInput.value = "";
    nameError.textContent = "";
    videoStatus.textContent = "";
    particles = [];
    clearInterval(celebrationInterval);
    window.setTimeout(() => userNameInput.focus(), 100);
});

function loadImage(source) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Unable to load image: ${source}`));
        image.src = source;
    });
}

function readWebmVint(data, offset, isIdentifier = false) {
    const firstByte = data[offset];
    if (firstByte === undefined || firstByte === 0) {
        throw new Error("The generated video has invalid WebM metadata.");
    }

    let marker = 0x80;
    let length = 1;
    while ((firstByte & marker) === 0) {
        marker >>= 1;
        length++;
    }
    if (length > (isIdentifier ? 4 : 8) || offset + length > data.length) {
        throw new Error("The generated video has invalid WebM metadata.");
    }

    let value = firstByte & (marker - 1);
    for (let index = 1; index < length; index++) {
        value = value * 256 + data[offset + index];
    }
    return {
        length,
        value,
        unknown: !isIdentifier && value === 2 ** (7 * length) - 1
    };
}

function readWebmElement(data, offset, parentEnd) {
    const id = readWebmVint(data, offset, true);
    const size = readWebmVint(data, offset + id.length);
    const payloadStart = offset + id.length + size.length;
    const end = size.unknown ? parentEnd : payloadStart + size.value;
    if (end > parentEnd || end < payloadStart) {
        throw new Error("The generated video has invalid WebM metadata.");
    }
    return {
        offset,
        id: Array.from(data.subarray(offset, offset + id.length), byte => byte.toString(16).padStart(2, "0")).join(""),
        idLength: id.length,
        sizeLength: size.length,
        size: size.value,
        unknownSize: size.unknown,
        payloadStart,
        end
    };
}

function encodeWebmSize(value, minimumLength) {
    let length = minimumLength;
    while (value > 2 ** (7 * length) - 2) {
        length++;
    }
    if (length > 8) throw new Error("The generated video is too large to finalize.");

    const encoded = new Uint8Array(length);
    let remaining = value;
    for (let index = length - 1; index >= 0; index--) {
        encoded[index] = remaining % 256;
        remaining = Math.floor(remaining / 256);
    }
    encoded[0] += 2 ** (8 - length);
    return encoded;
}

function joinBytes(parts) {
    const result = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
    let offset = 0;
    parts.forEach(part => {
        result.set(part, offset);
        offset += part.length;
    });
    return result;
}

async function addWebmDuration(blob, durationMs) {
    const data = new Uint8Array(await blob.arrayBuffer());
    const segmentId = "18538067";
    const infoId = "1549a966";
    const durationId = "4489";
    const scaleId = "2ad7b1";
    let segment;
    let offset = 0;

    while (offset < data.length) {
        const element = readWebmElement(data, offset, data.length);
        if (element.id === segmentId) {
            segment = element;
            break;
        }
        if (element.unknownSize) break;
        offset = element.end;
    }
    if (!segment) throw new Error("Could not locate WebM video metadata.");

    let info;
    offset = segment.payloadStart;
    while (offset < segment.end) {
        const element = readWebmElement(data, offset, segment.end);
        if (element.id === infoId) {
            info = element;
            break;
        }
        if (element.unknownSize) break;
        offset = element.end;
    }
    if (!info || info.unknownSize) throw new Error("Could not locate WebM duration metadata.");

    let timecodeScale = 1000000;
    let durationElement;
    const infoChildren = [];
    offset = info.payloadStart;
    while (offset < info.end) {
        const element = readWebmElement(data, offset, info.end);
        if (element.id === scaleId) {
            timecodeScale = 0;
            for (let index = element.payloadStart; index < element.end; index++) {
                timecodeScale = timecodeScale * 256 + data[index];
            }
            infoChildren.push(data.subarray(element.offset, element.end));
        } else if (element.id === durationId) {
            durationElement = element;
        } else {
            infoChildren.push(data.subarray(element.offset, element.end));
        }
        offset = element.end;
    }
    if (!timecodeScale || timecodeScale <= 0) {
        throw new Error("The generated video has an invalid timecode scale.");
    }

    const durationValue = new Uint8Array(8);
    new DataView(durationValue.buffer).setFloat64(0, durationMs * 1000000 / timecodeScale);
    const durationBytes = joinBytes([
        new Uint8Array([0x44, 0x89, 0x88]),
        durationValue
    ]);
    if (durationElement) {
        const durationHeader = joinBytes([
            data.subarray(durationElement.offset, durationElement.offset + durationElement.idLength),
            encodeWebmSize(durationValue.length, durationElement.sizeLength)
        ]);
        infoChildren.push(joinBytes([durationHeader, durationValue]));
    } else {
        infoChildren.push(durationBytes);
    }

    const infoPayload = joinBytes(infoChildren);
    const infoHeader = joinBytes([
        data.subarray(info.offset, info.offset + info.idLength),
        encodeWebmSize(infoPayload.length, info.sizeLength)
    ]);
    const updatedInfo = joinBytes([infoHeader, infoPayload]);
    const segmentPayload = joinBytes([
        data.subarray(segment.payloadStart, info.offset),
        updatedInfo,
        data.subarray(info.end, segment.end)
    ]);
    const segmentHeader = joinBytes([
        data.subarray(segment.offset, segment.offset + segment.idLength),
        segment.unknownSize
            ? data.subarray(segment.offset + segment.idLength, segment.payloadStart)
            : encodeWebmSize(segmentPayload.length, segment.sizeLength)
    ]);
    const updatedData = joinBytes([
        data.subarray(0, segment.offset),
        segmentHeader,
        segmentPayload,
        data.subarray(segment.end)
    ]);
    return new Blob([updatedData], { type: blob.type });
}

function drawRoundedRect(context, x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.lineTo(x + width - radius, y);
    context.quadraticCurveTo(x + width, y, x + width, y + radius);
    context.lineTo(x + width, y + height - radius);
    context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    context.lineTo(x + radius, y + height);
    context.quadraticCurveTo(x, y + height, x, y + height - radius);
    context.lineTo(x, y + radius);
    context.quadraticCurveTo(x, y, x + radius, y);
    context.closePath();
}

function drawCoverImage(context, image, width, height) {
    const scale = Math.max(width / image.width, height / image.height);
    const scaledWidth = image.width * scale;
    const scaledHeight = image.height * scale;
    context.drawImage(image, (width - scaledWidth) / 2, (height - scaledHeight) / 2, scaledWidth, scaledHeight);
}

function wrapCanvasText(context, text, maxWidth) {
    const words = text.split(/\s+/);
    const lines = [];
    let line = "";

    words.forEach(word => {
        const candidate = line ? `${line} ${word}` : word;
        if (line && context.measureText(candidate).width > maxWidth) {
            lines.push(line);
            line = word;
        } else {
            line = candidate;
        }
    });
    if (line) lines.push(line);
    return lines;
}

function drawVideoEffects(context, width, height) {
    drawCoverImage(context, canvas, width, height);
}

function drawWishVideoFrame(context, width, height, images, name) {
    const cardX = 44;
    const cardY = 192;
    const cardWidth = width - cardX * 2;
    const cardHeight = 1010;

    context.clearRect(0, 0, width, height);
    drawCoverImage(context, images.campus, width, height);
    context.fillStyle = "rgba(4, 12, 24, 0.66)";
    context.fillRect(0, 0, width, height);

    context.save();
    context.shadowColor = "rgba(0, 0, 0, 0.38)";
    context.shadowBlur = 35;
    drawRoundedRect(context, cardX, cardY, cardWidth, cardHeight, 34);
    context.fillStyle = "rgba(14, 29, 47, 0.73)";
    context.fill();
    context.restore();

    drawRoundedRect(context, cardX, cardY, cardWidth, cardHeight, 34);
    context.strokeStyle = "rgba(255, 255, 255, 0.45)";
    context.lineWidth = 2;
    context.stroke();

    const logoWidth = 320;
    const logoHeight = logoWidth * images.collegeLogo.height / images.collegeLogo.width;

    const centerX = width / 2;
    const emblemSize = 160;
    const emblemY = cardY + 36;
    context.beginPath();
    context.arc(centerX, emblemY + emblemSize / 2, emblemSize / 2 + 5, 0, Math.PI * 2);
    context.strokeStyle = "rgba(223, 186, 98, 0.72)";
    context.lineWidth = 2;
    context.stroke();
    context.save();
    context.beginPath();
    context.arc(centerX, emblemY + emblemSize / 2, emblemSize / 2, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = "#ffffff";
    context.fill();
    context.drawImage(images.departmentLogo, centerX - emblemSize / 2, emblemY, emblemSize, emblemSize);
    context.restore();

    context.textAlign = "center";
    context.fillStyle = "#f6dea0";
    context.font = "600 21px Montserrat, sans-serif";
    context.letterSpacing = "4px";
    context.fillText("A SPECIAL GREETING FOR", centerX, cardY + 246);
    context.letterSpacing = "0px";

    context.fillStyle = "#d9e1eb";
    context.font = "500 18px Montserrat, sans-serif";
    context.fillText("WELCOME TO", centerX, cardY + 294);

    context.fillStyle = "#f6dea0";
    context.font = "700 132px 'Cormorant Garamond', Georgia, serif";
    context.fillText("2027", centerX, cardY + 428);

    const lineGradient = context.createLinearGradient(centerX - 160, 0, centerX + 160, 0);
    lineGradient.addColorStop(0, "rgba(223, 186, 98, 0)");
    lineGradient.addColorStop(0.5, "#dfba62");
    lineGradient.addColorStop(1, "rgba(223, 186, 98, 0)");
    context.fillStyle = lineGradient;
    context.fillRect(centerX - 160, cardY + 450, 320, 2);

    context.fillStyle = "#fffaf0";
    context.font = "700 43px 'Cormorant Garamond', Georgia, serif";
    context.fillText("HAPPY NEW YEAR", centerX, cardY + 518);

    let nameFontSize = 38;
    context.font = `700 ${nameFontSize}px 'Cormorant Garamond', Georgia, serif`;
    while (context.measureText(name).width > cardWidth - 80 && nameFontSize > 22) {
        nameFontSize -= 2;
        context.font = `700 ${nameFontSize}px 'Cormorant Garamond', Georgia, serif`;
    }
    context.fillStyle = "#dfba62";
    context.fillText(name, centerX, cardY + 574);

    context.fillStyle = "#e3eaf3";
    context.font = "400 20px Montserrat, sans-serif";
    const messageLines = wrapCanvasText(context, wishMessage, cardWidth - 100);
    messageLines.slice(0, 4).forEach((line, index) => {
        context.fillText(line, centerX, cardY + 635 + index * 34);
    });

    const signatureY = cardY + 820;
    context.fillStyle = "#f6dea0";
    context.font = "italic 25px 'Cormorant Garamond', Georgia, serif";
    context.fillText("Warm Wishes From", centerX, signatureY);
    context.fillStyle = "#ffffff";
    context.font = "600 24px 'Cormorant Garamond', Georgia, serif";
    context.fillText("Head of the Department", centerX, signatureY + 42);
    context.fillStyle = "#dbe3ed";
    context.font = "400 16px Montserrat, sans-serif";
    context.fillText("Artificial Intelligence & Data Science", centerX, signatureY + 76);
    context.fillStyle = "#bac6d6";
    context.font = "400 13px Montserrat, sans-serif";
    context.fillText("Ramachandra College of Engineering, Eluru", centerX, signatureY + 112);

    drawVideoEffects(context, width, height);
    context.drawImage(images.collegeLogo, 20, 20, logoWidth, logoHeight);
    context.textAlign = "start";
}

async function downloadWishVideo() {
    if (!window.MediaRecorder || typeof HTMLCanvasElement.prototype.captureStream !== "function") {
        videoStatus.textContent = "Video download is not supported in this browser. Try the latest Chrome or Edge.";
        return;
    }

    downloadWishVideoBtn.disabled = true;
    replayBtn.disabled = true;
    videoStatus.textContent = "Preparing your personalized video…";
    let stream;
    let animationFrame;
    let recordingDuration = videoDuration;

    try {
        await document.fonts.ready;
        const [campus, collegeLogo, departmentLogo] = await Promise.all([
            loadImage("assets/campus-background.png"),
            loadImage("assets/college-logo-transparent.png"),
            loadImage("assets/raptor-logo.webp.jpeg")
        ]);
        const videoCanvas = document.createElement("canvas");
        videoCanvas.width = 720;
        videoCanvas.height = 1280;
        const videoContext = videoCanvas.getContext("2d");
        if (!videoContext) throw new Error("Could not initialize the video canvas.");

        stream = videoCanvas.captureStream(30);
        const mimeType = [
            "video/webm;codecs=vp9",
            "video/webm;codecs=vp8",
            "video/webm"
        ].find(type => MediaRecorder.isTypeSupported(type));
        if (!mimeType) throw new Error("This browser cannot encode a WebM video.");

        const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2400000 });
        const chunks = [];
        const finished = new Promise((resolve, reject) => {
            recorder.ondataavailable = event => {
                if (event.data.size) chunks.push(event.data);
            };
            recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
            recorder.onerror = event => reject(event.error || new Error("Video recording failed."));
        });

        const images = { campus, collegeLogo, departmentLogo };
        drawWishVideoFrame(videoContext, videoCanvas.width, videoCanvas.height, images, displayName.textContent);
        recorder.start(250);
        const startedAt = performance.now();
        function renderFrame(now) {
            const elapsed = now - startedAt;
            drawWishVideoFrame(videoContext, videoCanvas.width, videoCanvas.height, images, displayName.textContent);
            const secondsRemaining = Math.max(0, Math.ceil((videoDuration - elapsed) / 1000));
            videoStatus.textContent = `Creating your video… ${secondsRemaining}s`;
            if (elapsed < videoDuration) {
                animationFrame = requestAnimationFrame(renderFrame);
            } else {
                recordingDuration = Math.max(videoDuration, elapsed);
                recorder.stop();
            }
        }
        animationFrame = requestAnimationFrame(renderFrame);

        const videoBlob = await finished;
        if (!videoBlob.size) throw new Error("The generated video is empty.");
        const finalizedVideo = await addWebmDuration(videoBlob, recordingDuration);
        const downloadUrl = URL.createObjectURL(finalizedVideo);
        const link = document.createElement("a");
        const safeName = displayName.textContent.trim().replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "guest";
        link.href = downloadUrl;
        link.download = `new-year-2027-${safeName}.webm`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 60000);
        videoStatus.textContent = "Your 10-second video has been downloaded.";
    } catch (error) {
        videoStatus.textContent = `Could not create the video: ${error.message}`;
    } finally {
        if (animationFrame) cancelAnimationFrame(animationFrame);
        if (stream) stream.getTracks().forEach(track => track.stop());
        downloadWishVideoBtn.disabled = false;
        replayBtn.disabled = false;
    }
}

downloadWishVideoBtn.addEventListener("click", downloadWishVideo);
