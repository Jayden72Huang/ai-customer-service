export const supportedModels={deepseek:['deepseek-v4-flash','deepseek-flash','deepseek-v4-pro'],anthropic:['claude-sonnet-5-5','claude-haiku-5-5']} as const;
export type ModelProvider=keyof typeof supportedModels;
export interface ModelConnection {id:string;site_id:string;name:string;provider:ModelProvider;model:string;hint:string;created_at:string;revoked_at:string|null}
export class ModelConnectionError extends Error{constructor(message:string,readonly status=400){super(message);this.name='ModelConnectionError';}}
