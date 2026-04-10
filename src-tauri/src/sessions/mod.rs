use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{Mutex, oneshot};
use uuid::Uuid;

// ─── Session Status ───

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SessionStatus {
    Active,
    Idle,
    InProgress,
    WaitingForApproval,
    WaitingForAnswer,
    Completed,
}

impl SessionStatus {
    pub fn requires_attention(&self) -> bool {
        matches!(
            self,
            SessionStatus::WaitingForApproval | SessionStatus::WaitingForAnswer
        )
    }

    pub fn is_live(&self) -> bool {
        !matches!(self, SessionStatus::Completed)
    }
}

// ─── Session Model ───

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub id: String,
    pub source: String,
    pub status: SessionStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cwd: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_user_text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_assistant_message: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tool_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tool_input: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub terminal_pid: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub terminal_app: Option<String>,
    pub started_at: DateTime<Utc>,
    pub last_activity: DateTime<Utc>,
}

impl Session {
    pub fn new(id: String, source: String) -> Self {
        let now = Utc::now();
        Self {
            id,
            source,
            status: SessionStatus::Active,
            cwd: None,
            last_user_text: None,
            last_assistant_message: None,
            tool_name: None,
            tool_input: None,
            title: None,
            terminal_pid: None,
            terminal_app: None,
            started_at: now,
            last_activity: now,
        }
    }

    pub fn generate_id() -> String {
        Uuid::new_v4().to_string()
    }
}

// ─── Hook Event (from Python hook scripts) ───

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct HookEvent {
    pub session_id: Option<String>,
    pub hook_event_name: String,
    #[serde(default)]
    pub cwd: Option<String>,
    #[serde(default)]
    pub tool_name: Option<String>,
    #[serde(default)]
    pub tool_input: Option<serde_json::Value>,
    #[serde(default)]
    pub prompt: Option<String>,
    #[serde(default)]
    pub last_assistant_message: Option<String>,
    #[serde(default, rename = "_source")]
    pub source: Option<String>,
    #[serde(default, rename = "_ppid")]
    pub ppid: Option<u32>,
    #[serde(default, rename = "_tty")]
    pub tty: Option<String>,
    #[serde(default, rename = "_server_port")]
    pub server_port: Option<u16>,
}

// ─── Legacy WebSocket Payload (MCP compatibility) ───

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LegacyPayload {
    pub state: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub progress: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none", rename = "actionOptions")]
    pub action_options: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub log: Option<String>,
}

// ─── Pending Permission (held connection) ───

pub struct PendingPermission {
    pub request_id: String,
    pub session_id: String,
    pub tool_name: String,
    pub tool_input: serde_json::Value,
    pub responder: oneshot::Sender<PermissionResponse>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PermissionResponse {
    pub behavior: String, // "allow", "deny", "always"
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

// ─── Pending Question (held connection) ───

pub struct PendingQuestion {
    pub request_id: String,
    pub session_id: String,
    pub questions: Vec<serde_json::Value>,
    pub responder: oneshot::Sender<serde_json::Value>,
}

// ─── Session Store ───

pub struct SessionStore {
    sessions: HashMap<String, Session>,
    pending_permissions: HashMap<String, PendingPermission>,
    pending_questions: HashMap<String, PendingQuestion>,
}

impl SessionStore {
    pub fn new() -> Self {
        Self {
            sessions: HashMap::new(),
            pending_permissions: HashMap::new(),
            pending_questions: HashMap::new(),
        }
    }

    pub fn get_sessions(&self) -> Vec<Session> {
        let mut sessions: Vec<Session> = self.sessions.values().cloned().collect();
        sessions.sort_by(|a, b| {
            // Attention-requiring sessions first, then by last activity
            let a_attn = a.status.requires_attention();
            let b_attn = b.status.requires_attention();
            b_attn
                .cmp(&a_attn)
                .then(b.last_activity.cmp(&a.last_activity))
        });
        sessions
    }

    pub fn get_session(&self, id: &str) -> Option<&Session> {
        self.sessions.get(id)
    }

    pub fn session_count(&self) -> usize {
        self.sessions.len()
    }

    pub fn live_session_count(&self) -> usize {
        self.sessions
            .values()
            .filter(|s| s.status.is_live())
            .count()
    }

    pub fn attention_count(&self) -> usize {
        self.sessions
            .values()
            .filter(|s| s.status.requires_attention())
            .count()
    }

    // ─── Session lifecycle ───

    pub fn start_session(&mut self, id: String, source: String) -> &Session {
        let session = Session::new(id.clone(), source);
        self.sessions.insert(id.clone(), session);
        self.sessions.get(&id).unwrap()
    }

    pub fn update_session_status(&mut self, id: &str, status: SessionStatus) -> bool {
        if let Some(session) = self.sessions.get_mut(id) {
            session.status = status;
            session.last_activity = Utc::now();
            true
        } else {
            false
        }
    }

    pub fn update_session_tool(
        &mut self,
        id: &str,
        tool_name: Option<String>,
        tool_input: Option<serde_json::Value>,
    ) -> bool {
        if let Some(session) = self.sessions.get_mut(id) {
            session.tool_name = tool_name;
            session.tool_input = tool_input;
            session.last_activity = Utc::now();
            true
        } else {
            false
        }
    }

    pub fn update_session_prompt(&mut self, id: &str, prompt: String) -> bool {
        if let Some(session) = self.sessions.get_mut(id) {
            session.last_user_text = Some(prompt);
            session.last_activity = Utc::now();
            true
        } else {
            false
        }
    }

    pub fn end_session(&mut self, id: &str) -> bool {
        if let Some(session) = self.sessions.get_mut(id) {
            session.status = SessionStatus::Completed;
            session.last_activity = Utc::now();
            true
        } else {
            false
        }
    }

    pub fn remove_session(&mut self, id: &str) -> Option<Session> {
        self.pending_permissions.remove(id);
        self.pending_questions.remove(id);
        self.sessions.remove(id)
    }

    /// Remove completed sessions older than the given duration
    pub fn cleanup_stale_sessions(&mut self, max_age: chrono::Duration) {
        let cutoff = Utc::now() - max_age;
        let stale_ids: Vec<String> = self
            .sessions
            .iter()
            .filter(|(_, s)| s.status == SessionStatus::Completed && s.last_activity < cutoff)
            .map(|(id, _)| id.clone())
            .collect();

        for id in stale_ids {
            self.remove_session(&id);
        }
    }

    // ─── Permission management ───

    pub fn add_pending_permission(&mut self, perm: PendingPermission) {
        self.pending_permissions
            .insert(perm.session_id.clone(), perm);
    }

    pub fn resolve_permission(
        &mut self,
        session_id: &str,
        response: PermissionResponse,
    ) -> bool {
        if let Some(perm) = self.pending_permissions.remove(session_id) {
            let _ = perm.responder.send(response);
            // Restore session status
            if let Some(session) = self.sessions.get_mut(session_id) {
                session.status = SessionStatus::InProgress;
                session.last_activity = Utc::now();
            }
            true
        } else {
            false
        }
    }

    pub fn has_pending_permission(&self, session_id: &str) -> bool {
        self.pending_permissions.contains_key(session_id)
    }

    // ─── Question management ───

    pub fn add_pending_question(&mut self, question: PendingQuestion) {
        self.pending_questions
            .insert(question.session_id.clone(), question);
    }

    pub fn resolve_question(
        &mut self,
        session_id: &str,
        answer: serde_json::Value,
    ) -> bool {
        if let Some(q) = self.pending_questions.remove(session_id) {
            let _ = q.responder.send(answer);
            if let Some(session) = self.sessions.get_mut(session_id) {
                session.status = SessionStatus::InProgress;
                session.last_activity = Utc::now();
            }
            true
        } else {
            false
        }
    }

    // ─── Hook event processing ───

    pub fn apply_hook_event(&mut self, event: &HookEvent) -> Option<String> {
        let source = event.source.clone().unwrap_or_else(|| "unknown".into());
        let session_id = event
            .session_id
            .clone()
            .unwrap_or_else(|| self.find_or_create_session(&source, event));

        match event.hook_event_name.as_str() {
            "SessionStart" => {
                if !self.sessions.contains_key(&session_id) {
                    let session = self.start_session(session_id.clone(), source);
                    let mut session = session.clone();
                    session.cwd = event.cwd.clone();
                    session.terminal_pid = event.ppid;
                    self.sessions.insert(session_id.clone(), session);
                }
            }
            "SessionEnd" => {
                self.end_session(&session_id);
            }
            "UserPromptSubmit" => {
                if let Some(prompt) = &event.prompt {
                    self.update_session_prompt(&session_id, prompt.clone());
                }
                self.update_session_status(&session_id, SessionStatus::Active);
            }
            "PreToolUse" => {
                self.update_session_status(&session_id, SessionStatus::InProgress);
                self.update_session_tool(
                    &session_id,
                    event.tool_name.clone(),
                    event.tool_input.clone(),
                );
            }
            "PostToolUse" => {
                self.update_session_status(&session_id, SessionStatus::Active);
                if let Some(msg) = &event.last_assistant_message {
                    if let Some(session) = self.sessions.get_mut(&session_id) {
                        session.last_assistant_message = Some(msg.clone());
                        session.last_activity = Utc::now();
                    }
                }
            }
            "Stop" => {
                self.update_session_status(&session_id, SessionStatus::Idle);
                self.update_session_tool(&session_id, None, None);
            }
            "PermissionRequest" => {
                self.update_session_status(&session_id, SessionStatus::WaitingForApproval);
            }
            _ => {
                tracing::warn!("Unknown hook event: {}", event.hook_event_name);
            }
        }

        Some(session_id)
    }

    /// Find existing session by source + cwd match, or create a new one
    fn find_or_create_session(&mut self, source: &str, event: &HookEvent) -> String {
        // Try to match by source + cwd
        if let Some(cwd) = &event.cwd {
            for (id, session) in &self.sessions {
                if session.source == source
                    && session.cwd.as_deref() == Some(cwd)
                    && session.status.is_live()
                {
                    return id.clone();
                }
            }
        }

        // Try to match by source + ppid
        if let Some(ppid) = event.ppid {
            for (id, session) in &self.sessions {
                if session.source == source
                    && session.terminal_pid == Some(ppid)
                    && session.status.is_live()
                {
                    return id.clone();
                }
            }
        }

        // Create new session
        let id = Session::generate_id();
        let mut session = Session::new(id.clone(), source.to_string());
        session.cwd = event.cwd.clone();
        session.terminal_pid = event.ppid;
        self.sessions.insert(id.clone(), session);
        id
    }

    // ─── Legacy MCP support ───

    /// Convert a legacy MCP payload to a session update
    pub fn apply_legacy_payload(&mut self, payload: &LegacyPayload, session_id: &str) {
        let source = "mcp".to_string();

        if !self.sessions.contains_key(session_id) {
            let mut session = Session::new(session_id.to_string(), source);
            session.title = Some("MCP Agent".to_string());
            self.sessions.insert(session_id.to_string(), session);
        }

        let status = match payload.state.as_str() {
            "thinking" => SessionStatus::Active,
            "executing" => SessionStatus::InProgress,
            "success" => SessionStatus::Completed,
            "error" => SessionStatus::Completed,
            "action" => SessionStatus::WaitingForApproval,
            "idling" => SessionStatus::Idle,
            _ => SessionStatus::Active,
        };

        if let Some(session) = self.sessions.get_mut(session_id) {
            session.status = status;
            session.last_assistant_message = Some(payload.message.clone());
            session.last_activity = Utc::now();
            if let Some(tool) = &payload.log {
                session.tool_name = Some("error".to_string());
                session.tool_input =
                    Some(serde_json::Value::String(tool.clone()));
            }
        }
    }
}

pub type SharedSessionStore = Arc<Mutex<SessionStore>>;

pub fn new_shared_store() -> SharedSessionStore {
    Arc::new(Mutex::new(SessionStore::new()))
}
