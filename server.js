const WebSocket = require('ws');
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');

const app = express();
app.use(cors());
const PORT = process.env.PORT || 5000;

let apiResponseData = {
    id: "@NguyenTung2029s",
    phien: null,
    xuc_xac_1: null,
    xuc_xac_2: null,
    xuc_xac_3: null,
    tong: null,
    ket_qua: "",
    du_doan: "?",
    pattern: "",
    so_sanh: "Đang chờ kết quả..."
};

let historyData = []; 
const MAX_HISTORY_STORAGE = 500;

let currentSessionId = null;
let lastProcessedSessionId = null;
const patternHistory = [];
const sessionPredictions = new Map();

const WEBSOCKET_URL = "wss://websocket.azhkthg1.net/websocket?token=eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJhbW91bnQiOjAsInVzZXJuYW1lIjoiU0NfYXBpc3Vud2luMTIzIn0.hgrRbSV6vnBwJMg9ZFtbx3rRu9mX_hZMZ_m5gMNhkw0";
const WS_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Origin": "https://play.sun.win"
};
const RECONNECT_DELAY = 2500;
const PING_INTERVAL = 15000;
const MAX_PATTERN_HISTORY = 30;

const initialMessages = [
    [1, "MiniGame", "SC_anhlocbuwin", "WangLin", {
        "info": "{\"ipAddress\":\"14.172.129.70\",\"wsToken\":\"eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJnZW5kZXIiOjAsImNhblZpZXdTdGF0IjpmYWxzZSwiZGlzcGxheU5hbWUiOiJ0aWdlcl9idV93aW4iLCJib3QiOjAsImlzTWVyY2hhbnQiOmZhbHNlLCJ2ZXJpZmllZEJhbmtBY2NvdW50IjpmYWxzZSwicGxheUV2ZW50TG9iYnkiOmZhbHNlLCJjdXN0b21lcklkIjozMTg2NjY3MDEsImFmZklkIjoiZGVmYXVsdCIsImJhbm5lZCI6ZmFsc2UsImJyYW5kIjoic3VuLndpbiIsInRpbWVzdGFtcCI6MTc3MTIzMTgwMzQ5OCwibG9ja0dhbWVzIjpbXSwiYW1vdW50IjowLCJsb2NrQ2hhdCI6ZmFsc2UsInBob25lVmVyaWZpZWQiOmZhbHNlLCJpcEFkZHJlc3MiOiIxNC4xNzIuMTI5LjcwIiwibXV0ZSI6ZmFsc2UsImF2YXRhciI6Imh0dHBzOi8vaW1hZ2VzLnN3aW5zaG9wLm5ldC9pbWFnZXMvYXZhdGFyL2F2YXRhcl8wNC5wbmciLCJwbGF0Zm9ybUlkIjoxLCJ1c2VySWQiOiJlZGE0NDAzYS03ZDllLTQ5NTUtYWVkMy0xMDU2YjVhMDUxM2YiLCJyZWdUaW1lIjoxNzU4ODAyMjMyNDM4LCJwaG9uZSI6IiIsImRlcG9zaXQiOnRydWUsInVzZXJuYW1lIjoiU0NfYW5obG9jYnV3aW4ifQ.4FT1xAunF09GJzm276zFrM9V2BYd_BPsO_4mcdcRh-w\",\"locale\":\"vi\",\"userId\":\"eda4403a-7d9e-4955-aed3-1056b5a0513f\",\"username\":\"SC_anhlocbuwin\",\"timestamp\":1771231803499,\"refreshToken\":\"30fcde93570147388b3f92df33d75663.3180ff6693d9473db4027954e57c92b3\"}",
        "signature": "8D0448B9546D9F26855DE6B2A6C6B8F420137E610755CD8DCF78AE54528DA479757B5287127E936C84440A2DE1349CCA41A37B6A4A0254639BD4FF660AA6455B19666EABFE7C7B81A10A499199A9C23DFC2DF2AE188C483D21B17075DCFE472AE4C684915476B1F7C5E56F98306E18435CC5771774D859EAFD0B26E8D3A30EE"
    }],
    [6, "MiniGame", "taixiuPlugin", { cmd: 1005 }],
    [6, "MiniGame", "lobbyPlugin", { cmd: 10001 }]
];

const generateMd5Seed = (sessionId) => {
    if (!sessionId) return 0;
    const hash = crypto.createHash('md5').update(String(sessionId)).digest('hex');
    let seed = parseInt(hash.substring(0, 8), 16);
    const rotl = (n, b) => (n << b) | (n >>> (32 - b));
    seed ^= seed >>> 16;
    seed = Math.imul(seed, 0x7feb352d);
    seed = rotl(seed, 5);
    seed ^= seed >>> 15;
    return (seed >>> 0);
};

class PredictionAlgorithm {
    constructor() {
        const base = {
            'XXX': 'Tài',
            'XXXX': 'Xỉu',
            'XTT': 'Xỉu',
            'XTTX': 'Tài',
            'XTTXX': 'Xỉu',
            'XTXX': 'Tài',
            'XTXXT': 'Xỉu',
            'XTXXTX': 'Xỉu',
            'TTTXX': 'Tài',
            'TTTXXX': 'Tài',
            'TTTXXT': 'Xỉu',
            'TXTTXX': 'Tài',
            'XTTXXX': 'Tài',
            'TTXXTT': 'Tài',
            'TXXXTT': 'Tài',
            'XTTXT': 'Xỉu',
            'TXT': 'Tài',
            'TXTT': 'Xỉu'
        };
        this.patterns = this.autoSymmetry(base);
    }

    autoSymmetry(obj) {
        const full = { ...obj };
        for (const [p, res] of Object.entries(obj)) {
            const symP = p.replace(/T/g, '_').replace(/X/g, 'T').replace(/_/g, 'X');
            const symRes = res === 'Tài' ? 'Xỉu' : 'Tài';
            if (!full[symP]) full[symP] = symRes;
        }
        return full;
    }

    generatePrediction(history, sessionId) {
        const historyStr = history.join('');
        const sortedPatterns = Object.entries(this.patterns).sort((a, b) => b[0].length - a[0].length);

        for (const [p, res] of sortedPatterns) {
            if (historyStr.endsWith(p)) {
                console.log(`\x1b[33m[✨] KHỚP CẦU (${p.length} PHIÊN): ${p} -> ${res}\x1b[0m`);
                return res;
            }
        }
        
        const seed = generateMd5Seed(sessionId);
        const resRand = ((seed + 0x9e3779b9) >>> 31) === 1 ? "Tài" : "Xỉu";
        
        return resRand;
    }
}

const predictor = new PredictionAlgorithm();

function getOrCreatePrediction(sid) {
    if (sessionPredictions.has(sid)) return sessionPredictions.get(sid);
    const p = predictor.generatePrediction(patternHistory, sid);
    sessionPredictions.set(sid, p);
    if (sessionPredictions.size > 50) sessionPredictions.delete(sessionPredictions.keys().next().value);
    return p;
}

let ws = null, pingInterval = null, reconnectTimeout = null;

function connect() {
    if (ws) { ws.removeAllListeners(); ws.close(); }
    ws = new WebSocket(WEBSOCKET_URL, { headers: WS_HEADERS });

    ws.on('open', () => {
        console.log('\x1b[32m[✅] KẾT NỐI THÀNH CÔNG\x1b[0m');
        initialMessages.forEach((m, i) => setTimeout(() => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }, i * 600));
        clearInterval(pingInterval);
        pingInterval = setInterval(() => { if (ws.readyState === 1) ws.ping(); }, PING_INTERVAL);
    });

    ws.on('message', (msg) => {
        try {
            const data = JSON.parse(msg);
            if (!Array.isArray(data) || !data[1]) return;
            const { cmd, sid, d1, d2, d3, gBB } = data[1];

            if (cmd === 1008 && sid) {
                currentSessionId = sid;
                if (sid !== lastProcessedSessionId) {
                    lastProcessedSessionId = sid;
                    const pred = getOrCreatePrediction(sid);
                    apiResponseData.phien = sid;
                    apiResponseData.du_doan = pred;
                    apiResponseData.so_sanh = "Đang chờ kết quả...";
                    console.log(`\x1b[36m\n[🆔] PHIÊN: ${sid} | 🔮 DỰ ĐOÁN: ${pred}\x1b[0m`);
                }
            }

            if (cmd === 1003 && gBB && d1) {
                const total = d1 + d2 + d3;
                const resL = total > 10 ? "Tài" : "Xỉu";
                patternHistory.push(total > 10 ? "T" : "X");
                if (patternHistory.length > MAX_PATTERN_HISTORY) patternHistory.shift();

                const pred = getOrCreatePrediction(currentSessionId);
                const win = pred === resL;
                
                Object.assign(apiResponseData, { 
                    xuc_xac_1: d1, xuc_xac_2: d2, xuc_xac_3: d3, 
                    tong: total, ket_qua: resL, 
                    pattern: patternHistory.join(''), 
                    so_sanh: `Dự đoán: ${pred} | Kết quả: ${win ? "✅ ĐÚNG" : "❌ SAI"}` 
                });

                historyData.unshift({
                    phien: currentSessionId,
                    xuc_xac: `${d1}-${d2}-${d3}`,
                    tong: total,
                    ket_qua: resL,
                    du_doan: pred,
                    trang_thai: win ? "✅ WIN" : "❌ LOSS",
                    time: new Date().toLocaleTimeString()
                });

                if (historyData.length > MAX_HISTORY_STORAGE) historyData.pop();

                console.log(`\x1b[${win ? '32' : '31'}m[🎲] ${d1}-${d2}-${d3} = ${total} (${resL}) | ${win ? 'THẮNG' : 'THUA'}\x1b[0m`);
            }
        } catch (e) {}
    });

    ws.on('close', () => {
        clearInterval(pingInterval);
        clearTimeout(reconnectTimeout);
        reconnectTimeout = setTimeout(connect, RECONNECT_DELAY);
    });
    ws.on('error', () => ws.close());
}

app.get('/sunlon', (req, res) => res.json(apiResponseData));
app.get('/history', (req, res) => res.json(historyData));

app.listen(PORT, () => {
    console.log(`\x1b[35m[🌐] SERVER AURORA TOOL RUNNING: http://localhost:${PORT}\x1b[0m`);
    console.log(`[🔗] API Dự đoán: http://localhost:${PORT}/sunlon`);
    console.log(`[🔗] API Lịch sử: http://localhost:${PORT}/history`);
    connect();
});