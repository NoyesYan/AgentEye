import { motion } from "framer-motion";
import { Shield, X, Check, Infinity } from "lucide-react";
import { useStore } from "../../store/useStore";
import type { Session } from "../../types";

interface ApprovalCardProps {
  session: Session;
}

export function ApprovalCard({ session }: ApprovalCardProps) {
  const { approvePermission } = useStore();

  const toolName = session.toolName ?? "Unknown tool";
  const toolInput = session.toolInput;
  const preview = typeof toolInput === "object" && toolInput !== null
    ? JSON.stringify(toolInput, null, 2).slice(0, 200)
    : typeof toolInput === "string"
      ? toolInput.slice(0, 200)
      : "";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="bg-orange-500/10 border border-orange-500/20 rounded-xl p-3 mb-1"
    >
      {/* Header */}
      <div className="flex items-center gap-2 mb-2">
        <Shield size={14} className="text-orange-400" />
        <span className="text-orange-300 text-xs font-semibold">
          Permission Request
        </span>
      </div>

      {/* Tool name */}
      <div className="text-zinc-200 text-sm font-medium mb-1">{toolName}</div>

      {/* Preview */}
      {preview && (
        <pre className="text-zinc-500 text-xs bg-zinc-900/50 rounded-lg p-2 mb-3 overflow-x-auto max-h-24 whitespace-pre-wrap break-all">
          {preview}
        </pre>
      )}

      {/* Action buttons */}
      <div className="flex gap-2">
        <button
          onClick={() => approvePermission(session.id, "deny")}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium transition-colors"
        >
          <X size={12} />
          Deny
        </button>
        <button
          onClick={() => approvePermission(session.id, "allow")}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors"
        >
          <Check size={12} />
          Allow
        </button>
        <button
          onClick={() => approvePermission(session.id, "always")}
          className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 text-xs font-medium transition-colors"
          title="Always allow this tool"
        >
          <Infinity size={12} />
        </button>
      </div>
    </motion.div>
  );
}
