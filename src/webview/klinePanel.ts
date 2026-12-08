import * as Buffer from 'buffer';
import { ViewColumn } from 'vscode';
import { KlinePeriod, PERIOD_LABELS, getKlineSvg } from '../utils/kline';
import ReusedWebviewPanel from './ReusedWebviewPanel';

/** 交互式 K 线面板：周期切换（分时/5/10/30/日/周/月/年），主图 MA + MACD/成交额副图 */
export default function openKlinePanel(code: string, name: string, yestclose: number): void {
  const panel = ReusedWebviewPanel.create('guanlanKlinePanel', `K线 · ${name}`, ViewColumn.One, {
    enableScripts: true,
    retainContextWhenHidden: true,
  });
  const tabs = PERIOD_LABELS.map(
    (p) => `<button data-p="${p.key}" class="${p.key === 'min' ? 'active' : ''}">${p.label}</button>`
  ).join('');
  panel.webview.html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{background:#1e1e1e;color:#ddd;font-family:sans-serif;margin:0;padding:10px}
    .tabs button{background:#333;color:#ddd;border:none;padding:6px 14px;margin-right:4px;border-radius:4px;cursor:pointer;font-size:13px}
    .tabs button.active{background:#0e639c}
    #chart{margin-top:8px;text-align:center} img{max-width:100%}
    #err{color:#e05252;text-align:center;padding:16px}
  </style></head><body>
  <div class="tabs" id="tabs">${tabs}</div>
  <div id="chart">加载中…</div>
  <script>
    const vscode = acquireVsCodeApi();
    const tabsEl = document.getElementById('tabs');
    tabsEl.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      tabsEl.querySelectorAll('button').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      vscode.postMessage({ period: b.dataset.p });
    });
    window.addEventListener('message', (e) => {
      const d = e.data;
      document.getElementById('chart').innerHTML = d.img ? '<img src="' + d.img + '">' : '<div id="err">' + (d.err || '加载失败') + '</div>';
    });
    vscode.postMessage({ period: 'min' });
  </script></body></html>`;

  let current = 'min';
  const send = async (period: string): Promise<void> => {
    const myPeriod = period;
    current = period;
    const svg = await getKlineSvg(code, period as KlinePeriod, Number(yestclose || 0));
    if (current !== myPeriod) return;
    panel.webview.postMessage({
      img: svg ? `data:image/svg+xml;base64,${Buffer.Buffer.from(svg).toString('base64')}` : '',
      err: svg ? '' : 'K线数据加载失败（检查网络）',
    });
  };
  panel.webview.onDidReceiveMessage((m) => void send(m.period));
  void send('min');
}
