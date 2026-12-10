// 插件运行在 sandbox iframe 里，只能通过 window.tdHostBridge 与宿主通信
import './style.css';

const bridge = window.tdHostBridge;

async function main() {
  // 等宿主注入上下文（模式、当前主题令牌、卡片配置）
  const ctx = bridge ? await bridge.ready() : null;
  const config = ctx?.config ?? {};

  const root = document.getElementById('app');
  root.innerHTML = `
    <div class="card">
      <h1>演示卡片</h1>
      <p class="muted">模式：${ctx?.mode ?? '未知'}</p>
      <button id="ping">点一下</button>
    </div>
  `;

  document.getElementById('ping').addEventListener('click', () => {
    // 时间类/轮询类卡片：卡片隐藏时必须停掉，这里只是演示交互
    root.querySelector('.muted').textContent = `配置：${JSON.stringify(config)}`;
  });

  // 卡片尺寸变化由宿主推送，做成响应式而不是写死像素
  bridge?.onResize?.((size) => {
    root.dataset.size = `${size.width}x${size.height}`;
  });
}

main();
