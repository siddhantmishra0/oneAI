const BASE_URL = import.meta.env.VITE_SERVER_URL;

export async function sendMessageStream(formData, { onStep, onAgent, onToken, onDone, onError } = {}) {
    const response = await fetch(`${BASE_URL}/api/agent/stream`, {
        method: "POST",
        body: formData,
        credentials: "include",
    });

    if (!response.ok || !response.body) {
        let message = `Request failed (${response.status})`;
        try {
            const errJson = await response.json();
            if (errJson?.message) message = errJson.message;
        } catch {
            // ignore non-json body
        }
        onError?.(message);
        return null;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalPayload = null;

    const processFrame = (frame) => {
        if (!frame.trim()) return;
        let eventName = "message";
        const dataLines = [];

        for (const line of frame.split(/\r?\n/)) {
            if (line.startsWith("event:")) {
                eventName = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
                dataLines.push(line.slice(5).trim());
            }
        }

        if (dataLines.length === 0) return;
        let payload;
        try {
            payload = JSON.parse(dataLines.join("\n"));
        } catch {
            return;
        }

        if (eventName === "step") onStep?.(payload);
        else if (eventName === "agent") onAgent?.(payload);
        else if (eventName === "token") onToken?.(payload?.text || "");
        else if (eventName === "done") {
            finalPayload = payload;
            onDone?.(payload);
        } else if (eventName === "error") {
            onError?.(payload?.message || "Stream error");
        }
    };

    while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() || "";

        for (const frame of frames) {
            processFrame(frame);
        }
    }

    if (buffer.trim()) {
        processFrame(buffer);
    }

    return finalPayload;
}

export default sendMessageStream;
