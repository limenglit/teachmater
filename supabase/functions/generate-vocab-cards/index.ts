import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { internalErrorResponse } from '../_shared/responses.ts';
import { callDeepSeek, callLovableAI, cardsToResponse } from './lib.ts';

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export interface Body {
  topic: string;
  count?: number;
  audience?: string;
  hint?: string;
}

const SYSTEM_PROMPT = `你是教学词库设计助手。根据用户给出的主题，生成"消消乐"匹配学习卡片。
每张卡片包含一对配对内容：word（题面/术语/英文/缩写等），definition（对应的中文释义/解释/对照）。
- word 与 definition 必须语义一一对应、简洁、不超过 20 个字符（用于卡片显示）。
- 严禁重复；尽量覆盖经典/高频内容。
- 必要时可附 example（一句话示例，可省略）。
仅通过 emit_cards 工具返回结果，不要输出其他文本。`;

export function buildPrompt(b: Body): string {
  const audience = b.audience ? `适用对象：${b.audience}。` : '';
  const hint = b.hint ? `补充说明：${b.hint}。` : '';
  const count = Math.max(2, Math.min(40, b.count ?? 10));
  return `${audience}${hint}请围绕主题"${b.topic}"，生成 ${count} 对匹配卡片，调用 emit_cards 返回。`;
}

// deno-lint-ignore no-explicit-any
type Json = any;

export interface HandlerDeps {
  /** Resolve the calling user from the Authorization header. Return null when invalid. */
  getUserFromAuth: (authHeader: string) => Promise<{ id: string } | null>;
  /** Server-side quota check. Return false when the user is over the limit. */
  consumeQuota: (userId: string) => Promise<boolean>;
  /** Primary AI call (Lovable Gateway). May throw 'RATE_LIMIT' or other errors. */
  callPrimary: (messages: Json[]) => Promise<Json>;
  /** Fallback AI call (DeepSeek). May throw on failure. */
  callFallback: (messages: Json[]) => Promise<Json>;
}

export async function handleRequest(
  req: Request,
  deps: HandlerDeps,
): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }
    const user = await deps.getUserFromAuth(authHeader);
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const quotaOk = await deps.consumeQuota(user.id);
    if (quotaOk === false) {
      return new Response(JSON.stringify({ error: '已达今日 AI 使用上限' }), {
        status: 429, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json()) as Body;
    if (!body?.topic || typeof body.topic !== 'string') {
      return new Response(JSON.stringify({ error: '缺少 topic' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }
    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildPrompt(body) },
    ];

    let json: Json;
    try {
      json = await deps.callPrimary(messages);
    } catch (e) {
      const msg = String((e as Error)?.message || '');
      if (msg === 'RATE_LIMIT') {
        return new Response(JSON.stringify({ error: 'AI 请求过于频繁，请稍后重试' }), {
          status: 429,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
      console.warn('Lovable AI failed, falling back to DeepSeek:', msg);
      try {
        json = await deps.callFallback(messages);
      } catch (e2) {
        console.error('DeepSeek fallback failed:', e2);
        return new Response(JSON.stringify({ error: 'AI 生成失败，请稍后重试' }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    return cardsToResponse(json, CORS_HEADERS);
  } catch (e) {
    console.error('generate-vocab-cards error:', e);
    return internalErrorResponse(CORS_HEADERS);
  }
}

/** Default production dependencies — wired to live Supabase + AI providers. */
function defaultDeps(authHeader: string): HandlerDeps {
  const authClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const svc = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  return {
    getUserFromAuth: async () => {
      const { data, error } = await authClient.auth.getUser();
      if (error || !data?.user) return null;
      return { id: data.user.id };
    },
    consumeQuota: async (userId) => {
      const { data } = await svc.rpc('consume_ai_quota', { p_scene: 'generate-vocab-cards', p_user_id: userId });
      return data !== false;
    },
    callPrimary: callLovableAI,
    callFallback: callDeepSeek,
  };
}

serve((req) => handleRequest(req, defaultDeps(req.headers.get('Authorization') ?? '')));
