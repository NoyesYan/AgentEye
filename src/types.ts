export type AgentState = 'idling' | 'thinking' | 'executing' | 'action' | 'success' | 'error';

export interface AgentPayload {
  state: AgentState;
  message: string;
  progress?: number;
  actionOptions?: string[];
  log?: string;
}
