import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  Sparkles,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  isSupabaseConfigured,
  signInWithEmail,
  signOutAccount,
  signUpWithEmail,
  SUPABASE_SCHEMA_SQL,
} from '../services/supabaseSync';
import { AuthUserSummary, PlanState, SupabaseProjectConfig } from '../types/plan';

interface CloudSyncModalProps {
  open: boolean;
  config: SupabaseProjectConfig;
  configSource: 'local' | 'env' | 'none';
  user: AuthUserSummary | null;
  realtimeConnected: boolean;
  state: PlanState;
  onClose: () => void;
  onSaveConfig: (nextConfig: SupabaseProjectConfig) => void;
  onAuthSuccess: (user: AuthUserSummary) => Promise<void>;
  onSignedOut: () => void;
  onManualSync: () => Promise<void>;
  onImportStateJson: (nextState: PlanState) => void;
  onLoadDemoData: () => void;
}

/**
 * Supabase 账号登录与 0 元实时云同步弹窗：
 * - 已预置环境变量时，任何设备打开直接输入邮箱/密码登录即可毫秒级同步
 * - 尚未预置时，支持 1 分钟粘贴 Project URL / Anon Key 与一键复制建表 SQL
 */
export function CloudSyncModal({
  open,
  config,
  configSource,
  user,
  realtimeConnected,
  state,
  onClose,
  onSaveConfig,
  onAuthSuccess,
  onSignedOut,
  onManualSync,
  onImportStateJson,
  onLoadDemoData,
}: CloudSyncModalProps) {
  const [draftConfig, setDraftConfig] = useState<SupabaseProjectConfig>(config);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [showProjectSetup, setShowProjectSetup] = useState(!isSupabaseConfigured(config));
  const [showSql, setShowSql] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDraftConfig(config);
    setShowProjectSetup(!isSupabaseConfigured(config));
  }, [config, open]);

  if (!open) return null;

  const activeConfig = isSupabaseConfigured(draftConfig) ? draftConfig : config;
  const ready = isSupabaseConfigured(activeConfig);

  const handleSaveProjectConfig = () => {
    if (!isSupabaseConfigured(draftConfig)) {
      setFeedback({
        type: 'err',
        text: '请填入有效的 Supabase Project URL（以 https:// 开头）与 Anon / Publishable Key。',
      });
      return;
    }
    onSaveConfig(draftConfig);
    setShowProjectSetup(false);
    setFeedback({
      type: 'ok',
      text: '云数据库连接信息已保存！现在可以用邮箱和密码注册或登录你的专属同步账号。',
    });
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) {
      setFeedback({ type: 'err', text: '请先填写并保存 Supabase 项目连接信息。' });
      return;
    }
    if (!email.trim() || password.length < 6) {
      setFeedback({ type: 'err', text: '请输入有效邮箱，且密码不少于 6 位。' });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      if (authMode === 'signin') {
        const signedInUser = await signInWithEmail(activeConfig, email, password);
        await onAuthSuccess(signedInUser);
        setPassword('');
        setFeedback({
          type: 'ok',
          text: `欢迎回来，${signedInUser.email}！已自动合并本地与云端计划并开启实时同步。`,
        });
      } else {
        const res = await signUpWithEmail(activeConfig, email, password);
        setPassword('');
        if (res.needsEmailConfirmation) {
          setFeedback({
            type: 'ok',
            text: '注册成功！请打开邮箱点击确认链接后再登录（或在 Supabase Auth → Providers → Email 关闭 Confirm email 实现免验证秒登）。',
          });
          setAuthMode('signin');
        } else if (res.user) {
          await onAuthSuccess(res.user);
          setFeedback({
            type: 'ok',
            text: `账号 ${res.user.email} 注册并登录成功！已将当前计划同步至云端。`,
          });
        }
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '认证失败，请稍后重试。',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await signOutAccount(activeConfig);
      onSignedOut();
      setFeedback({ type: 'ok', text: '已退出云端账号，本地计划数据依然保留在当前浏览器。' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '退出失败',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
      setFeedback({
        type: 'ok',
        text: '已复制建表 SQL！去 Supabase 控制台 → SQL Editor 粘贴并点击 Run 即可。',
      });
    } catch {
      setShowSql(true);
      setFeedback({ type: 'ok', text: '已展开 SQL 脚本，请全选复制。' });
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yinkai-plan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadJson = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as PlanState;
        if (parsed.schemaVersion !== 1 || !parsed.days) {
          throw new Error('JSON 文件结构不匹配');
        }
        onImportStateJson(parsed);
        setFeedback({ type: 'ok', text: '已成功从本地 JSON 备份恢复并合并数据。' });
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : '导入 JSON 失败',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-label="云端账号与多端实时同步"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="card-header" style={{ marginBottom: 14 }}>
          <h2 className="card-title">
            <Cloud size={18} style={{ color: 'var(--terracotta)' }} />
            云端账号与实时同步
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭弹窗">
            <X size={15} />
          </button>
        </div>

        {/* 1. 已登录账号状态面板 */}
        {user ? (
          <div className="study-pass" style={{ marginBottom: 16 }}>
            <div className="pass-top">
              <div>
                <div className="pass-live-row">
                  <span className="live-pulse" aria-hidden="true" />
                  <span>
                    {realtimeConnected ? 'Supabase 实时推送已连接' : '云端账号已登录'}
                  </span>
                </div>
                <div className="pass-place-title" style={{ fontSize: '1.02rem' }}>
                  {user.email}
                </div>
                <div className="pass-tip">
                  台式机与图书馆笔记本登录同一账号即可毫秒级自动同步，断网时自动本地缓存。
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onManualSync();
                    setFeedback({ type: 'ok', text: '已完成一次双向拉取与合并同步。' });
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <RefreshCw size={13} className={busy ? 'spin' : ''} />
                立即同步
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                onClick={handleSignOut}
              >
                <LogOut size={13} />
                退出登录
              </button>
            </div>
          </div>
        ) : (
          /* 2. 未登录：邮箱密码登录/注册卡片 */
          <div style={{ marginBottom: 16 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 12,
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <div className="segmented" role="group" aria-label="登录或注册切换">
                <button
                  type="button"
                  className={authMode === 'signin' ? 'active-core' : ''}
                  onClick={() => setAuthMode('signin')}
                >
                  <LogIn size={13} />
                  登录已有账号
                </button>
                <button
                  type="button"
                  className={authMode === 'signup' ? 'active-bonus' : ''}
                  onClick={() => setAuthMode('signup')}
                >
                  <UserPlus size={13} />
                  注册新账号
                </button>
              </div>

              {ready && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowProjectSetup((v) => !v)}
                >
                  <Database size={13} />
                  {showProjectSetup ? '收起云库配置' : '查看/修改云库'}
                </button>
              )}
            </div>

            {ready && (
              <form onSubmit={handleAuthSubmit}>
                <div className="form-grid">
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>邮箱</label>
                    <input
                      type="email"
                      className="text-input"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>密码（至少 6 位）</label>
                    <input
                      type="password"
                      className="text-input"
                      placeholder="请输入密码"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={6}
                      required
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12 }}>
                  <button type="submit" className="btn btn-accent" disabled={busy}>
                    {authMode === 'signin' ? <LogIn size={14} /> : <UserPlus size={14} />}
                    {busy ? '处理中...' : authMode === 'signin' ? '登录并同步计划' : '注册并开启云同步'}
                  </button>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    登录后本地计划会自动合并上传，不会丢失
                  </span>
                </div>
              </form>
            )}
          </div>
        )}

        {/* 3. Supabase 0元云数据库项目连接配置（首次配置或修改时展开） */}
        {showProjectSetup && (
          <div className="helper-box" style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <strong>
                Supabase 0 元云数据库配置
                {configSource === 'env' && '（已由部署环境预置）'}
              </strong>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopySql}>
                <Copy size={12} />
                复制建表 SQL
              </button>
            </div>
            <ol style={{ marginBottom: 12 }}>
              <li>
                前往 <strong>supabase.com</strong> 用 GitHub 一键免费登录并新建 Project（0 元免绑卡）。
              </li>
              <li>
                在左侧 <strong>SQL Editor</strong> 粘贴运行上方建表 SQL（只需做一次，已含行级隐私隔离与实时推送）。
              </li>
              <li>
                在 <strong>Project Settings → Data API / API Keys</strong> 复制 <code>Project URL</code> 与{' '}
                <code>anon / publishable key</code> 填入下方即可；发布到 GitHub Pages 时写入仓库 Secrets 即可全设备免填。
              </li>
            </ol>

            <div className="field">
              <label>Supabase Project URL</label>
              <input
                type="url"
                className="text-input"
                placeholder="https://xxxxxxxxxxxx.supabase.co"
                value={draftConfig.url}
                onChange={(e) => setDraftConfig({ ...draftConfig, url: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Anon / Publishable Key</label>
              <input
                type="password"
                className="text-input"
                placeholder="eyJhbGci... 或 sb_publishable_..."
                value={draftConfig.anonKey}
                onChange={(e) => setDraftConfig({ ...draftConfig, anonKey: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveProjectConfig}>
                保存云库连接
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowSql((v) => !v)}
              >
                {showSql ? '隐藏 SQL 预览' : '预览建表 SQL'}
              </button>
            </div>

            {showSql && (
              <pre className="sql-preview">
                <code>{SUPABASE_SCHEMA_SQL}</code>
              </pre>
            )}
          </div>
        )}

        {feedback && (
          <div
            className={`editorial-note ${feedback.type === 'ok' ? 'sweet-spot' : 'overload'}`}
            style={{ marginTop: 0, marginBottom: 14 }}
          >
            {feedback.type === 'ok' && (
              <CheckCircle2 size={15} style={{ color: 'var(--sage)', flexShrink: 0, marginTop: 2 }} />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* 4. 本地 JSON 备份与示例数据体验 */}
        <div
          style={{
            paddingTop: 14,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleDownloadJson}>
              <Download size={13} />
              导出 JSON 备份
            </button>
            <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={13} />
              导入 JSON 备份
              <input type="file" accept=".json" hidden onChange={handleUploadJson} />
            </label>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              onLoadDemoData();
              setFeedback({
                type: 'ok',
                text: '已载入近 14 天示例计划与图书馆打卡记录，方便你体验热力图与防破窗机制！',
              });
            }}
          >
            <Sparkles size={13} />
            填充示例数据体验
          </button>
        </div>
      </div>
    </div>
  );
}
