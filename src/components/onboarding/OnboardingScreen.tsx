import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import {
  Sparkles,
  Check,
  Plug,
  ArrowRight,
  Loader2,
  AlertTriangle,
} from "lucide-react";

const TOOL_INFO: Record<string, { name: string; icon: string; desc: string }> = {
  claude: { name: "Claude Code", icon: "🟠", desc: "Anthropic CLI" },
  codex: { name: "Codex", icon: "🔵", desc: "OpenAI CLI" },
  gemini: { name: "Gemini CLI", icon: "🟣", desc: "Google CLI" },
  cursor: { name: "Cursor", icon: "🟢", desc: "Cursor IDE" },
};

interface OnboardingScreenProps {
  onComplete: () => void;
}

export function OnboardingScreen({ onComplete }: OnboardingScreenProps) {
  const [step, setStep] = useState<"welcome" | "detect" | "install" | "done">("welcome");
  const [detectedTools, setDetectedTools] = useState<string[]>([]);
  const [installedTools, setInstalledTools] = useState<string[]>([]);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDetect = async () => {
    setStep("detect");
    try {
      const tools = await invoke<string[]>("detect_tools");
      setDetectedTools(tools);
    } catch (e) {
      setError(`Detection failed: ${e}`);
    }
  };

  const handleInstall = async () => {
    setInstalling(true);
    setError(null);
    try {
      const result = await invoke<string[]>("install_hooks");
      setInstalledTools(result);
      setStep("done");
    } catch (e) {
      setError(`Install failed: ${e}`);
    } finally {
      setInstalling(false);
    }
  };

  const handleSkip = () => {
    setStep("done");
  };

  return (
    <div className="px-4 py-3">
      <AnimatePresence mode="wait">
        {step === "welcome" && (
          <StepContainer key="welcome">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles size={16} className="text-blue-400" />
              <span className="text-zinc-200 text-sm font-semibold">
                Welcome to AgentEye
              </span>
            </div>
            <p className="text-zinc-400 text-xs leading-relaxed mb-4">
              AgentEye monitors your AI coding tools and shows real-time status
              in this floating indicator. Let's set things up.
            </p>
            <button
              onClick={handleDetect}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-xs font-medium transition-colors focus:outline-none focus:ring-1 focus:ring-blue-400"
            >
              Get Started
              <ArrowRight size={12} />
            </button>
          </StepContainer>
        )}

        {step === "detect" && (
          <StepContainer key="detect">
            <div className="flex items-center gap-2 mb-3">
              <Plug size={14} className="text-blue-400" />
              <span className="text-zinc-200 text-xs font-semibold">
                Detected Tools
              </span>
            </div>

            {detectedTools.length > 0 ? (
              <div className="flex flex-col gap-1.5 mb-3">
                {detectedTools.map((tool) => {
                  const info = TOOL_INFO[tool];
                  return (
                    <div
                      key={tool}
                      className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-zinc-800/50"
                    >
                      <span className="text-sm">{info?.icon ?? "🤖"}</span>
                      <div className="flex-1">
                        <span className="text-zinc-200 text-xs font-medium">
                          {info?.name ?? tool}
                        </span>
                        <span className="text-zinc-500 text-xs ml-1.5">
                          {info?.desc ?? ""}
                        </span>
                      </div>
                      <Check size={12} className="text-green-400" />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-zinc-500 text-xs mb-3">
                No AI tools detected. You can install hooks later from Settings.
              </p>
            )}

            {error && (
              <div className="flex items-center gap-1.5 text-red-400 text-xs mb-3">
                <AlertTriangle size={12} />
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={handleSkip}
                className="flex-1 px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-600 text-zinc-300 text-xs font-medium transition-colors focus:outline-none focus:ring-1 focus:ring-zinc-500"
              >
                Skip
              </button>
              {detectedTools.length > 0 && (
                <button
                  onClick={handleInstall}
                  disabled={installing}
                  className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium transition-colors focus:outline-none focus:ring-1 focus:ring-blue-400"
                >
                  {installing ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Plug size={12} />
                  )}
                  {installing ? "Installing..." : "Install Hooks"}
                </button>
              )}
            </div>
          </StepContainer>
        )}

        {step === "done" && (
          <StepContainer key="done">
            <div className="flex items-center gap-2 mb-3">
              <Check size={16} className="text-green-400" />
              <span className="text-zinc-200 text-sm font-semibold">
                All Set!
              </span>
            </div>

            {installedTools.length > 0 && (
              <p className="text-zinc-400 text-xs mb-2">
                Hooks installed for:{" "}
                {installedTools
                  .map((t) => TOOL_INFO[t]?.name ?? t)
                  .join(", ")}
              </p>
            )}

            <p className="text-zinc-500 text-xs leading-relaxed mb-4">
              AgentEye will now monitor your AI tools. The pill above shows
              real-time status. Click it to expand for details.
            </p>

            <button
              onClick={onComplete}
              className="w-full px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-xs font-medium transition-colors focus:outline-none focus:ring-1 focus:ring-blue-400"
            >
              Done
            </button>
          </StepContainer>
        )}
      </AnimatePresence>
    </div>
  );
}

function StepContainer({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.15 }}
    >
      {children}
    </motion.div>
  );
}
