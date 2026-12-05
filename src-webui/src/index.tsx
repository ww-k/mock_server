import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import "@ui-sdk/core/web.css"
import './styles.css';

function App() {
  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark" aria-hidden="true">M</div>
        <div>
          <p className="eyebrow">DEVELOPMENT TOOL</p>
          <h1>Mock Server</h1>
        </div>
        <div className="connection-state"><span /> 服务已启动</div>
      </header>

      <section className="workspace" aria-labelledby="workspace-title">
        <div className="workspace-heading">
          <div>
            <p className="eyebrow">WORKSPACE</p>
            <h2 id="workspace-title">接口管理</h2>
          </div>
          <button type="button" disabled>添加接口</button>
        </div>
        <div className="empty-state">
          <div className="empty-symbol" aria-hidden="true">＋</div>
          <h3>还没有配置 Mock 接口</h3>
          <p>添加接口后，可以设置响应内容或转发到上游服务。</p>
        </div>
      </section>

      <footer>API 服务 <code>127.0.0.1:{import.meta.env.MOCK_SERVER_PORT}</code></footer>
    </main>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element was not found.');

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
