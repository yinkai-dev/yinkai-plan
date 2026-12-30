import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  CheckCircle2,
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

export type AppearanceMode = 'system' | 'light' | 'dark';

interface CloudSyncModalProps {
  open: boolean;
  config: SupabaseProjectConfig;
  configSource: 'local' | 'env' | 'none';
  user: AuthUserSummary | null;
  realtimeConnected: boolean;
  appearance: AppearanceMode;
  state: PlanState;
  onClose: () => void;
  onChangeAppearance: (next: AppearanceMode) => void;
  onSaveConfig: (nextConfig: SupabaseProjectConfig) => void;
  onAuthSuccess: (user: AuthUserSummary) => Promise<void>;
  onSignedOut: () => void;
  onManualSync: () => Promise<void>;
  onImportStateJson: (nextState: PlanState) => void;
  onLoadDemoData: () => void;
}

/**
 * Apple Sheet 风格云端账号、外观与数据管理面板（web-build.md › Sheet & settings.md）
 */
export function CloudSyncModal({
  open,
  config,
  configSource,
  user,
  realtimeConnected,
  appearance,
  state,
  onClose,
  onChangeAppearance,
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
        text: '请填入有效的 Supabase Project URL（以 https:// 开头）与 Publishable Key。',
      });
      return;
    }
    onSaveConfig(draftConfig);
    setShowProjectSetup(false);
    setFeedback({
      type: 'ok',
      text: '云数据库连接信息已保存，现在可以用邮箱和密码登录或注册。',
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
            text: '注册成功！请查收确认邮件后再登录（或在 Supabase Auth 设置中关闭 Confirm email 免验证秒登）。',
          });
          setAuthMode('signin');
        } else if (res.user) {
          await onAuthSuccess(res.user);
          setFeedback({
            type: 'ok',
            text: `账号 ${res.user.email} 注册并登录成功，计划已同步至云端。`,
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
      setFeedback({ type: 'ok', text: '已退出云端账号，本地计划数据依然保留。' });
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
        text: '已复制建表 SQL，去 Supabase SQL Editor 粘贴运行即可。',
      });
    } catch {
      setShowSql(true);
      setFeedback({ type: 'ok', text: '已展开 SQL 脚本，请手动复制。' });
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
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-label="云端账号与偏好设置"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-grabber" aria-hidden="true" />
        <div className="sheet-header">
          <h2 className="card-headline">云端同步与设置</h2>
          <button
            type="button"
            className="toolbar-icon-btn"
            onClick={onClose}
            aria-label="关闭设置"
          >
            <X size={18} />
          </button>
        </div>

        {/* 1. 云端账号登录态 */}
        {user ? (
          <div className="venue-pass-box" style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 'var(--text-caption-1)', fontWeight: 600, color: 'var(--green-text)' }}>
              {realtimeConnected ? '● Supabase 实时推送已连接' : '● 云端账号已登录'}
            </div>
            <div style={{ fontSize: 'var(--text-headline)', fontWeight: 700, marginTop: 4 }}>
              {user.email}
            </div>
            <div style={{ fontSize: 'var(--text-footnote)', color: 'var(--label-2)', marginTop: 4 }}>
              台式机与图书馆笔记本登录同一账号即可实时同步，断网自动本地缓存。
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-prominent btn-compact"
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
                <RefreshCw size={14} className={busy ? 'spin' : ''} />
                立即同步
              </button>
              <button
                type="button"
                className="btn btn-tinted btn-compact"
                disabled={busy}
                onClick={handleSignOut}
              >
                <LogOut size={14} />
                退出登录
              </button>
            </div>
          </div>
        ) : (
          <div style={{ marginBottom: 16 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
                marginBottom: 14,
              }}
            >
              <div className="segmented" role="group" aria-label="登录或注册">
                <button
                  type="button"
                  aria-pressed={authMode === 'signin'}
                  onClick={() => setAuthMode('signin')}
                >
                  登录已有账号
                </button>
                <button
                  type="button"
                  aria-pressed={authMode === 'signup'}
                  onClick={() => setAuthMode('signup')}
                >
                  注册新账号
                </button>
              </div>

              {ready && (
                <button
                  type="button"
                  className="btn btn-plain btn-compact"
                  onClick={() => setShowProjectSetup((v) => !v)}
                >
                  <Database size={14} />
                  {showProjectSetup ? '收起云库配置' : '查看云库配置'}
                </button>
              )}
            </div>

            {ready && (
              <form onSubmit={handleAuthSubmit}>
                <div className="form-grid">
                  <div className="field-group" style={{ marginBottom: 0 }}>
                    <label className="field-label" htmlFor="auth-email">
                      邮箱
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      className="apple-field"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field-group" style={{ marginBottom: 0 }}>
                    <label className="field-label" htmlFor="auth-password">
                      密码（至少 6 位）
                    </label>
                    <input
                      id="auth-password"
                      type="password"
                      className="apple-field"
                      placeholder="请输入密码"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={6}
                      required
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 14, flexWrap: 'wrap' }}>
                  <button type="submit" className="btn btn-prominent" disabled={busy}>
                    {authMode === 'signin' ? <LogIn size={15} /> : <UserPlus size={15} />}
                    {busy ? '处理中...' : authMode === 'signin' ? '登录并同步计划' : '注册并开启云同步'}
                  </button>
                  <span style={{ fontSize: 'var(--text-caption-1)', color: 'var(--label-2)' }}>
                    登录后本地计划自动合并上传，不会丢失
                  </span>
                </div>
              </form>
            )}
          </div>
        )}

        {/* 2. 云库连接配置（默认在预置环境变量后收起） */}
        {showProjectSetup && (
          <div className="venue-pass-box" style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ fontSize: 'var(--text-footnote)' }}>
                Supabase 0 元云库配置{configSource === 'env' ? '（部署环境已预置）' : ''}
              </strong>
              <button type="button" className="btn btn-plain btn-compact" onClick={handleCopySql}>
                <Copy size={13} />
                复制建表 SQL
              </button>
            </div>

            <div className="field-group">
              <label className="field-label">Supabase Project URL</label>
              <input
                type="url"
                className="apple-field"
                placeholder="https://xxxxxxxxxxxx.supabase.co"
                value={draftConfig.url}
                onChange={(e) => setDraftConfig({ ...draftConfig, url: e.target.value })}
              />
            </div>

            <div className="field-group">
              <label className="field-label">Publishable / Anon Key</label>
              <input
                type="password"
                className="apple-field"
                placeholder="sb_publishable_..."
                value={draftConfig.anonKey}
                onChange={(e) => setDraftConfig({ ...draftConfig, anonKey: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-tinted btn-compact" onClick={handleSaveProjectConfig}>
                保存连接配置
              </button>
              <button
                type="button"
                className="btn btn-plain btn-compact"
                onClick={() => setShowSql((v) => !v)}
              >
                {showSql ? '隐藏 SQL' : '预览 SQL'}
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
          <div className="capacity-advice" style={{ marginTop: 0, marginBottom: 14 }}>
            {feedback.type === 'ok' && (
              <CheckCircle2 size={16} style={{ color: 'var(--green)', flexShrink: 0, marginTop: 1 }} />
            )}
            <span style={{ color: feedback.type === 'err' ? 'var(--red-fill)' : 'var(--label)' }}>
              {feedback.text}
            </span>
          </div>
        )}

        {/* 3. 外观预览（遵循 dark-mode.md：默认跟随系统，仅在设置面板提供切换） */}
        <div
          style={{
            paddingTop: 14,
            borderTop: '0.5px solid var(--separator)',
            marginBottom: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div style={{ fontSize: 'var(--text-footnote)', fontWeight: 600 }}>外观模式</div>
            <div style={{ fontSize: 'var(--text-caption-1)', color: 'var(--label-2)' }}>
              推荐跟随系统自动切换明暗
            </div>
          </div>
          <div className="segmented" role="group" aria-label="外观模式选择">
            <button
              type="button"
              aria-pressed={appearance === 'system'}
              onClick={() => onChangeAppearance('system')}
            >
              跟随系统
            </button>
            <button
              type="button"
              aria-pressed={appearance === 'light'}
              onClick={() => onChangeAppearance('light')}
            >
              浅色
            </button>
            <button
              type="button"
              aria-pressed={appearance === 'dark'}
              onClick={() => onChangeAppearance('dark')}
            >
              深色
            </button>
          </div>
        </div>

        {/* 4. 本地备份与示例数据 */}
        <div
          style={{
            paddingTop: 14,
            borderTop: '0.5px solid var(--separator)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-tinted btn-compact" onClick={handleDownloadJson}>
              <Download size={14} />
              导出备份
            </button>
            <label className="btn btn-tinted btn-compact" style={{ cursor: 'pointer' }}>
              <Upload size={14} />
              导入备份
              <input type="file" accept=".json" hidden onChange={handleUploadJson} />
            </label>
          </div>

          <button
            type="button"
            className="btn btn-plain btn-compact"
            onClick={() => {
              onLoadDemoData();
              setFeedback({
                type: 'ok',
                text: '已载入近 14 天示例计划与图书馆打卡记录，方便预览完整视觉与数据效果。',
              });
            }}
          >
            <Sparkles size={14} />
            填充示例数据
          </button>
        </div>
      </div>
    </div>
  );
}
