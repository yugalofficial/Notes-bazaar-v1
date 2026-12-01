/**
 * NotesBazaar Cart Store & Plan Pricing Helpers
 *
 * Lightweight localStorage-backed shopping bag with reactive CustomEvent sync
 * so Navbar, ProductDetail, Cart Drawer, and Checkout stay cleanly synchronized.
 */

import { Note } from '../types';

export type PlanTierId = 'standard' | 'pro_bundle';

export interface PlanTierOption {
  id: PlanTierId;
  label: string;
  subtitle: string;
  surcharge: number;
  badge?: string;
}

export interface CartItem {
  productId: string;
  title: string;
  examType: string;
  category: string;
  planId: PlanTierId;
  planLabel: string;
  basePrice: number;
  planPrice: number;
  originalPrice?: number;
  thumbnail: string;
  pagesCount?: string;
}

export const CART_STORAGE_KEY = 'nb_cart_v1';
export const CART_CHANGE_EVENT = 'nb:cart-change';
export const CART_DRAWER_EVENT = 'nb:cart-drawer';

export const PRO_BUNDLE_SURCHARGE_INR = 99;

export function getPlanOptionsForNote(note: Note): PlanTierOption[] {
  return [
    {
      id: 'standard',
      label: `Only Notes (${note.pagesCount || 'Complete Digital PDF'})`,
      subtitle: 'Instant email delivery + lifetime dashboard library access',
      surcharge: 0,
    },
    {
      id: 'pro_bundle',
      label: 'Notes + Exam Practice & Revision Pack',
      subtitle: 'Includes high-yield PYQ revision guide & priority exam updates',
      surcharge: PRO_BUNDLE_SURCHARGE_INR,
      badge: 'Most Preferred',
    },
  ];
}

export function computePlanPrice(basePrice: number, planId: PlanTierId): number {
  const cleanBase = Math.max(0, Math.round(Number(basePrice || 0)));
  return planId === 'pro_bundle' ? cleanBase + PRO_BUNDLE_SURCHARGE_INR : cleanBase;
}

export function getCartItems(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCartItems(items: CartItem[]) {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CART_CHANGE_EVENT, { detail: items }));
  }
}

export function addToCart(item: CartItem): CartItem[] {
  const existing = getCartItems();
  const filtered = existing.filter((x) => x.productId !== item.productId);
  const next = [item, ...filtered];
  saveCartItems(next);
  return next;
}

export function removeFromCart(productId: string): CartItem[] {
  const next = getCartItems().filter((x) => x.productId !== productId);
  saveCartItems(next);
  return next;
}

export function clearCart() {
  saveCartItems([]);
}

export function openCartDrawer() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CART_DRAWER_EVENT, { detail: { open: true } }));
  }
}
