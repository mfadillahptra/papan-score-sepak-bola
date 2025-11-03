// ...existing code...
const http = require('http');
const url = require('url');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

let home = 0;
let away = 0;
let running = false;
let seconds = 0;
let timer = null;
const clients = []; // SSE clients

function formatTime(s) {
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function broadcast() {
  const data = JSON.stringify({ home, away, time: formatTime(seconds), seconds, running });
  clients.forEach(res => {
    try { res.write(`data: ${data}\n\n`); } catch (e) { /* ignore */ }
  });
}

function render() {
  console.clear();
  console.log('=============================');
  console.log('   SCOREBOARD - Sepak Bola   ');
  console.log('=============================');
  console.log(` Home : ${home}    Away : ${away}`);
  console.log(` Time : ${formatTime(seconds)}   ${running ? '(Running)' : '(Paused)'}`);
  console.log('-----------------------------');
  console.log('Perintah (terminal):');
  console.log(' h  -> goal Home');
  console.log(' a  -> goal Away');
  console.log(' p  -> start/pause timer');
  console.log(' r  -> reset match');
  console.log(' s  -> show score (refresh)');
  console.log(' q  -> keluar');
  console.log('-----------------------------');
  process.stdout.write('Masukkan perintah: ');
  broadcast();
}

function startTimer() {
  if (timer) return;
  running = true;
  timer = setInterval(() => {
    seconds++;
    render();
  }, 1000);
}

function stopTimer() {
  running = false;
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  render();
}

function resetMatch() {
  home = 0;
  away = 0;
  seconds = 0;
  stopTimer();
  render();
}

function handleAction(cmd) {
  const c = (cmd || '').toLowerCase();
  if (c === 'h') { home++; render(); }
  else if (c === 'a') { away++; render(); }
  else if (c === 'p') { if (running) stopTimer(); else startTimer(); }
  else if (c === 'r') { resetMatch(); }
  else if (c === 's') { render(); }
}

// HTTP server + SSE + action endpoints
const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url, true);

  if (parsed.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Scoreboard Sepak Bola</title>
<style>
  :root{
    --bg:#0f1724; --card:#0b1220; --muted:#94a3b8; --accent:#06b6d4;
    --accent-2:#7c3aed; --white:#e6eef8;
  }
  *{box-sizing:border-box}
  body{
    margin:0; font-family:Inter,system-ui,Segoe UI,Roboto,Arial,sans-serif;
    background:linear-gradient(180deg,#041021 0%, #071227 60%);
    color:var(--white); -webkit-font-smoothing:antialiased;
    -moz-osx-font-smoothing:grayscale; padding:24px;
    display:flex; align-items:center; justify-content:center; min-height:100vh;
  }
  .wrap{width:100%;max-width:960px}
  .top{display:flex; gap:16px; align-items:center; justify-content:space-between; margin-bottom:18px}
  h1{margin:0;font-size:18px; color:var(--muted)}
  .card{
    background:linear-gradient(180deg, rgba(255,255,255,0.02), rgba(255,255,255,0.01));
    border-radius:12px; padding:20px; box-shadow:0 6px 24px rgba(2,6,23,0.6);
  }
  .scoreboard{display:flex; gap:16px; align-items:center; justify-content:space-between; flex-wrap:wrap}
  .team{
    flex:1 1 38%; background:linear-gradient(180deg, rgba(255,255,255,0.015), transparent);
    padding:18px; border-radius:10px; text-align:center;
  }
  .team input{width:100%;background:transparent;border:0;color:var(--white);font-size:16px;text-align:center;outline:none}
  .score{font-size:64px;font-weight:700;margin:6px 0;letter-spacing:1px}
  .vs{font-size:18px;color:var(--muted)}
  .controls{flex:1 1 24%; display:flex; flex-direction:column; gap:10px; align-items:center}
  .time{
    font-size:28px;font-weight:600;background:linear-gradient(90deg,var(--accent),var(--accent-2));
    -webkit-background-clip:text;background-clip:text;color:transparent;padding:6px 12px;border-radius:8px;
  }
  .btn-row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
  button{
    background:linear-gradient(180deg,rgba(255,255,255,0.03),rgba(0,0,0,0.08));
    color:var(--white); border:0;padding:8px 12px;border-radius:8px;cursor:pointer;font-weight:600;
    transition:transform .08s ease, box-shadow .08s ease;
  }
  button.primary{background:linear-gradient(90deg,var(--accent),var(--accent-2));box-shadow:0 6px 18px rgba(7,89,100,0.12)}
  button.ghost{background:transparent;border:1px solid rgba(255,255,255,0.06)}
  button:active{transform:translateY(1px)}
  .small{font-size:13px;padding:6px 10px}
  .muted{color:var(--muted);font-size:13px;margin-top:8px;text-align:center}
  .log{margin-top:14px;background:rgba(255,255,255,0.02);padding:10px;border-radius:8px;max-height:120px;overflow:auto;font-size:13px;color:var(--muted)}
  @media(max-width:720px){
    .score{font-size:44px}
    .controls{flex:1 1 100%}
    .team{flex-basis:48%}
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="top">
    <h1>Scoreboard Sepak Bola</h1>
    <div style="color:var(--muted);font-size:13px">Tekan H / A = Goal, P = Start/Pause, R = Reset</div>
  </div>

  <div class="card">
    <div class="scoreboard">
      <div class="team" id="homeCard">
        <input id="homeName" value="Home" maxlength="20" />
        <div class="score" id="homeScore">0</div>
        <div class="muted">Tim Tuan Rumah</div>
      </div>

      <div class="controls">
        <div class="time" id="time">00:00</div>
        <div class="muted" id="state">(Paused)</div>

        <div class="btn-row" style="margin-top:12px">
          <button class="primary" id="btnStart">Start</button>
          <button id="btnGoalHome" class="small">Goal Home</button>
          <button id="btnGoalAway" class="small">Goal Away</button>
          <button id="btnReset" class="ghost small">Reset</button>
        </div>

        <div class="muted" style="margin-top:8px">Kontrol lewat keyboard: H A P R</div>
      </div>

      <div class="team" id="awayCard">
        <input id="awayName" value="Away" maxlength="20" />
        <div class="score" id="awayScore">0</div>
        <div class="muted">Tim Tandang</div>
      </div>
    </div>

    <div class="log" id="log"></div>
  </div>
</div>

<script>
  const evt = new EventSource('/events');
  const homeScoreEl = document.getElementById('homeScore');
  const awayScoreEl = document.getElementById('awayScore');
  const timeEl = document.getElementById('time');
  const stateEl = document.getElementById('state');
  const logEl = document.getElementById('log');
  const homeNameEl = document.getElementById('homeName');
  const awayNameEl = document.getElementById('awayName');

  function addLog(text){
    const p = document.createElement('div');
    p.textContent = text;
    logEl.prepend(p);
    while(logEl.childElementCount > 50) logEl.removeChild(logEl.lastChild);
  }

  evt.onmessage = e => {
    const d = JSON.parse(e.data);
    homeScoreEl.textContent = d.home;
    awayScoreEl.textContent = d.away;
    timeEl.textContent = d.time;
    stateEl.textContent = d.running ? '(Running)' : '(Paused)';
  };

  function sendAction(cmd){
    fetch('/action?cmd=' + cmd).catch(err => console.error(err));
  }

  document.getElementById('btnStart').addEventListener('click', () => {
    sendAction('p');
    addLog('Toggle timer');
  });
  document.getElementById('btnGoalHome').addEventListener('click', () => {
    sendAction('h'); addLog('Goal untuk ' + homeNameEl.value);
  });
  document.getElementById('btnGoalAway').addEventListener('click', () => {
    sendAction('a'); addLog('Goal untuk ' + awayNameEl.value);
  });
  document.getElementById('btnReset').addEventListener('click', () => {
    if(confirm('Reset skor dan waktu?')){ sendAction('r'); addLog('Reset pertandingan'); }
  });

  homeNameEl.addEventListener('change', () => addLog('Nama home diubah: ' + homeNameEl.value));
  awayNameEl.addEventListener('change', () => addLog('Nama away diubah: ' + awayNameEl.value));

  document.addEventListener('keydown', e => {
    if(document.activeElement.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if(k === 'h'){ sendAction('h'); addLog('Goal untuk ' + homeNameEl.value); }
    if(k === 'a'){ sendAction('a'); addLog('Goal untuk ' + awayNameEl.value); }
    if(k === 'p'){ sendAction('p'); addLog('Toggle timer'); }
    if(k === 'r'){ if(confirm('Reset pertandingan?')){ sendAction('r'); addLog('Reset pertandingan'); } }
  });
</script>
</body>
</html>`);
  } else if (parsed.pathname === '/events') {
    // SSE endpoint
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    res.write('\n');
    clients.push(res);
    const init = JSON.stringify({ home, away, time: formatTime(seconds), seconds, running });
    res.write(`data: ${init}\n\n`);
    req.on('close', () => {
      const idx = clients.indexOf(res);
      if (idx !== -1) clients.splice(idx, 1);
    });
  } else if (parsed.pathname === '/action') {
    const cmd = (parsed.query.cmd || '').toLowerCase();
    handleAction(cmd);
    res.writeHead(204);
    res.end();
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(3000, () => {
  console.log('Web scoreboard running at http://localhost:3000');
});

// terminal input handling
rl.on('line', (input) => {
  const cmd = input.trim().toLowerCase();
  if (cmd === 'h') { home++; render(); }
  else if (cmd === 'a') { away++; render(); }
  else if (cmd === 'p') { if (running) stopTimer(); else startTimer(); }
  else if (cmd === 'r') { resetMatch(); }
  else if (cmd === 's') { render(); }
  else if (cmd === 'q') {
    stopTimer();
    console.log('\nKeluar. Terima kasih.');
    rl.close();
    process.exit(0);
  } else {
    console.log('Perintah tidak dikenali.');
    render();
  }
});

render();
// ...existing code...