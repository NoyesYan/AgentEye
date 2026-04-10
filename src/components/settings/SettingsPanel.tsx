import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Settings,
  Monitor,
  Volume2,
  VolumeX,
  Keyboard,
  Plug,
  X,
  RotateCcw,
} from "lucide-react";
import { useStore } from "../../store/useStore";
import type { AppConfig } from "../../types";
import { invoke } from "@tauri-apps/api/core";

type Tab = "display" | "sound" | "shortcuts" | "hooks";

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "display", label: "Display", icon: <Monitor size={14} /> },
  { id: "sound", label: "Sound", icon: <Volume2 size={14} /> },
  { id: "shortcuts", label: "Shortcuts", icon: <Keyboard size={14} /> },
  { id: "hooks", label: "Hooks", icon: <Plug size={14} /> },
];

interface SettingsPanelProps {
  onClose: () => void;
}

export function SettingsPanel({ onClose }: SettingsPanelProps) {
  const { config, updateConfig } = useStore();
  const [activeTab, setActiveTab] = useState<Tab>("display");
  const [hookResult, setHookResult] = useState<string | null>(null);
  const [hookLoading, setHookLoading] = useState(false);

  if (!config) return null;

  const update = (patch: Partial<AppConfig>) => {
    updateConfig({ ...config, ...patch });
  };

  const handleInstallHooks = async () => {
    setHookLoading(true);
    try {
      const result = await invoke<string>("install_hooks");
      setHookResult(result);
    } catch (e) {
      setHookResult(`Error: ${e}`);
    } finally {
      setHookLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 28 }}
      className="overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-zinc-800/50">
        <div className="flex items-center gap-2 text-zinc-300">
          <Settings size={14} />
          <span className="text-xs font-semibold">Settings</span>
        </div>
        <button
          onClick={onClose}
          aria-label="Close settings"
          className="text-zinc-500 hover:text-zinc-300 active:text-zinc-100 transition-colors p-0.5 rounded hover:bg-zinc-800/50 focus:outline-none focus:ring-1 focus:ring-zinc-500"
        >
          <X size={14} />
        </button>
      </div>

      {/* Tab bar */}
      <div className="flex gap-0.5 px-3 py-1.5 border-b border-zinc-800/30">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors focus:outline-none focus:ring-1 focus:ring-zinc-500 ${
              activeTab === tab.id
                ? "bg-zinc-700/60 text-zinc-200"
                : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/30 active:bg-zinc-800/50"
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="px-3.5 py-3 max-h-64 overflow-y-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.12 }}
          >
            {activeTab === "display" && (
              <DisplaySettings config={config} update={update} />
            )}
            {activeTab === "sound" && (
              <SoundSettings config={config} update={update} />
            )}
            {activeTab === "shortcuts" && (
              <ShortcutSettings config={config} />
            )}
            {activeTab === "hooks" && (
              <HookSettings
                loading={hookLoading}
                result={hookResult}
                onInstall={handleInstallHooks}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

// ─── Display Tab ───

function DisplaySettings({
  config,
  update,
}: {
  config: AppConfig;
  update: (patch: Partial<AppConfig>) => void;
}) {
  const d = config.display;

  return (
    <div className="flex flex-col gap-3">
      <SettingRow label="Opacity">
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={0.3}
            max={1}
            step={0.05}
            value={d.opacity}
            onChange={(e) =>
              update({
                display: { ...d, opacity: parseFloat(e.target.value) },
              })
            }
            className="w-24 h-1 accent-blue-500 bg-zinc-700 rounded-full appearance-none cursor-pointer"
          />
          <span className="text-zinc-500 text-xs w-8 text-right">
            {Math.round(d.opacity * 100)}%
          </span>
        </div>
      </SettingRow>

      <SettingRow label="Show tool names">
        <Toggle
          value={d.showToolNames}
          onChange={(v) => update({ display: { ...d, showToolNames: v } })}
        />
      </SettingRow>

      <SettingRow label="Show session time">
        <Toggle
          value={d.showSessionTime}
          onChange={(v) => update({ display: { ...d, showSessionTime: v } })}
        />
      </SettingRow>

      <SettingRow label="Auto-start on login">
        <Toggle
          value={config.general.launchAtLogin}
          onChange={(v) =>
            update({ general: { ...config.general, launchAtLogin: v } })
          }
        />
      </SettingRow>
    </div>
  );
}

// ─── Sound Tab ───

function SoundSettings({
  config,
  update,
}: {
  config: AppConfig;
  update: (patch: Partial<AppConfig>) => void;
}) {
  const s = config.sound;

  return (
    <div className="flex flex-col gap-3">
      <SettingRow label="Sound effects">
        <Toggle
          value={s.enabled}
          onChange={(v) => update({ sound: { ...s, enabled: v } })}
        />
      </SettingRow>

      {s.enabled && (
        <SettingRow label="Volume">
          <div className="flex items-center gap-2">
            {s.volume === 0 ? (
              <VolumeX size={12} className="text-zinc-500" />
            ) : (
              <Volume2 size={12} className="text-zinc-400" />
            )}
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.volume}
              onChange={(e) =>
                update({
                  sound: { ...s, volume: parseFloat(e.target.value) },
                })
              }
              className="w-20 h-1 accent-blue-500 bg-zinc-700 rounded-full appearance-none cursor-pointer"
            />
            <span className="text-zinc-500 text-xs w-8 text-right">
              {Math.round(s.volume * 100)}%
            </span>
          </div>
        </SettingRow>
      )}
    </div>
  );
}

// ─── Shortcut Tab ───

function ShortcutSettings({ config }: { config: AppConfig }) {
  const sc = config.shortcuts;

  return (
    <div className="flex flex-col gap-3">
      <ShortcutRow label="Toggle panel" keys={sc.togglePanel} />
      <ShortcutRow label="Approve all" keys={sc.approveAll} />
      <ShortcutRow label="Deny all" keys={sc.denyAll} />
      <ShortcutRow label="Collapse" keys="Escape" />
    </div>
  );
}

function ShortcutRow({ label, keys }: { label: string; keys: string }) {
  const parts = keys.replace("CmdOrCtrl", "Ctrl").split("+");
  return (
    <SettingRow label={label}>
      <div className="flex items-center gap-1">
        {parts.map((key, i) => (
          <span key={i}>
            <kbd className="bg-zinc-800 border border-zinc-700 text-zinc-400 text-xs px-1.5 py-0.5 rounded font-mono">
              {key}
            </kbd>
            {i < parts.length - 1 && (
              <span className="text-zinc-600 text-xs mx-0.5">+</span>
            )}
          </span>
        ))}
      </div>
    </SettingRow>
  );
}

// ─── Hooks Tab ───

function HookSettings({
  loading,
  result,
  onInstall,
}: {
  loading: boolean;
  result: string | null;
  onInstall: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-zinc-500 text-xs leading-relaxed">
        Install hook scripts for your AI coding tools. Hooks let AgentEye
        monitor tool activity and request approval for dangerous operations.
      </p>

      <button
        onClick={onInstall}
        disabled={loading}
        className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-700 disabled:text-zinc-500 text-white text-xs font-medium transition-colors"
      >
        {loading ? (
          <RotateCcw size={12} className="animate-spin" />
        ) : (
          <Plug size={12} />
        )}
        {loading ? "Installing..." : "Install Hooks for All Tools"}
      </button>

      {result && (
        <pre className="text-xs bg-zinc-900/50 border border-zinc-800/50 rounded-lg p-2 text-zinc-400 whitespace-pre-wrap max-h-32 overflow-y-auto">
          {result}
        </pre>
      )}

      <div className="text-zinc-600 text-xs">
        <p className="font-medium text-zinc-500 mb-1">Supported tools:</p>
        <ul className="space-y-0.5 pl-3">
          <li>• Claude Code</li>
          <li>• Codex</li>
          <li>• Gemini CLI</li>
          <li>• Cursor</li>
          <li>• GitHub Copilot (via MCP)</li>
        </ul>
      </div>
    </div>
  );
}

// ─── Reusable Components ───

function SettingRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-zinc-300 text-xs">{label}</span>
      {children}
    </div>
  );
}

function Toggle({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`relative w-8 h-4.5 rounded-full transition-colors focus:outline-none focus:ring-1 focus:ring-blue-400 ${
        value ? "bg-blue-600" : "bg-zinc-700"
      }`}
      style={{ minWidth: 32, height: 18 }}
    >
      <motion.div
        animate={{ x: value ? 14 : 2 }}
        transition={{ type: "spring", stiffness: 500, damping: 30 }}
        className="absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white shadow-sm"
        style={{ width: 14, height: 14, top: 2 }}
      />
    </button>
  );
}
