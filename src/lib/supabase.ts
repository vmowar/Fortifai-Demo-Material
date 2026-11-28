import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  'https://iagdhvrlypymniqmicys.supabase.co';

const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_1pKywoEaAn1Vjoslyrdw0g_4cP6L8BS';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type PortalEventType =
  | 'GATE_LOGIN'
  | 'TAB_VIEW'
  | 'ROI_SIMULATION'
  | 'DOMAIN_EXPIRED_BLOCKED';

export interface DomainAccessWindowRow {
  company_domain: string;
  first_accessed_at: string;
  expires_at: string;
  is_revoked: boolean;
  extended_count: number;
  updated_by: string | null;
  updated_at: string;
}

export interface DomainVerificationResult {
  allowed: boolean;
  reason?: 'INVALID_EMAIL' | 'NOT_REGISTERED' | 'REVOKED' | 'EXPIRED';
  domain?: string;
  internal?: boolean;
  first_accessed_at?: string;
  expires_at?: string;
  days_remaining?: number;
}

export interface PortalAccessLogRow {
  id: string | number;
  created_at: string;
  portal: string | null;
  event_type: string;
  full_name: string | null;
  email: string;
  access_code: string | null;
  tab_viewed: string | null;
  user_agent: string | null;
}

export interface PortalEventVisitor {
  name: string;
  email: string;
  accessCode: string;
}

export function isFortifaiEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith('@fortifai.io');
}

/**
 * Silently logs external visitor gate logins and tab views to `public.portal_access_logs`.
 * - Skips inserting rows if email ends with `@fortifai.io` (matches database RLS policy).
 * - Fails silently so network or RLS policies never interrupt executive UX.
 */
export async function logPortalEvent(
  visitor: PortalEventVisitor | null | undefined,
  eventType: PortalEventType,
  tabViewed?: string
): Promise<void> {
  if (!visitor || !visitor.email) {
    return;
  }

  const normalizedEmail = visitor.email.trim().toLowerCase();
  if (isFortifaiEmail(normalizedEmail)) {
    return;
  }

  try {
    await supabase.from('portal_access_logs').insert({
      portal: 'overview',
      event_type: eventType,
      full_name: visitor.name.trim(),
      email: normalizedEmail,
      access_code: visitor.accessCode.trim().toUpperCase(),
      tab_viewed: tabViewed ?? null,
      user_agent:
        typeof navigator !== 'undefined' ? navigator.userAgent : null,
    });
  } catch {
    // Fail silently so UX never blocks
  }
}

export async function verifyDomainAccess(
  email: string,
  registerIfNew: boolean
): Promise<DomainVerificationResult | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { allowed: false, reason: 'INVALID_EMAIL' };
  }
  if (isFortifaiEmail(normalized)) {
    return { allowed: true, domain: 'fortifai.io', internal: true };
  }
  try {
    const { data, error } = await supabase.rpc('verify_domain_access', {
      p_email: normalized,
      p_register_if_new: registerIfNew,
    });
    if (error || !data) {
      return null;
    }
    return data as DomainVerificationResult;
  } catch {
    return null;
  }
}
