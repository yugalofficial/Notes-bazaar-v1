import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, ShoppingBag, Trash2, ArrowRight, ShieldCheck } from 'lucide-react';
import {
  CART_CHANGE_EVENT,
  CART_DRAWER_EVENT,
  CartItem,
  getCartItems,
  removeFromCart,
} from '../utils/cartStore';

const CartDrawer: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CartItem[]>(() => getCartItems());
  const navigate = useNavigate();

  useEffect(() => {
    const onCartChange = (e: Event) => {
      const detail = (e as CustomEvent<CartItem[]>).detail;
      setItems(Array.isArray(detail) ? detail : getCartItems());
    };
    const onDrawerToggle = (e: Event) => {
      const detail = (e as CustomEvent<{ open?: boolean }>).detail;
      setOpen(detail?.open !== false);
    };
    window.addEventListener(CART_CHANGE_EVENT, onCartChange);
    window.addEventListener(CART_DRAWER_EVENT, onDrawerToggle);
    return () => {
      window.removeEventListener(CART_CHANGE_EVENT, onCartChange);
      window.removeEventListener(CART_DRAWER_EVENT, onDrawerToggle);
    };
  }, []);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + Number(item.planPrice || 0), 0);

  const handleCheckout = () => {
    setOpen(false);
    if (items.length > 0) {
      navigate('/checkout', {
        state: {
          productId: items[0].productId,
          planId: items[0].planId,
          fromCart: true,
        },
      });
    } else {
      navigate('/shop');
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping Bag">
      <div
        onClick={() => setOpen(false)}
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs transition-opacity"
      />
      <aside className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag size={18} className="text-violet-700 dark:text-violet-400" />
            <h2 className="font-heading font-bold text-base text-slate-900 dark:text-white">
              Your Study Bag ({items.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close bag"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-grow overflow-y-auto p-5 space-y-3.5">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag size={36} className="mx-auto text-slate-300 dark:text-slate-600" />
              <p className="font-semibold text-sm text-slate-700 dark:text-slate-300">Your study bag is empty</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add any exam PDF pack to proceed to secure Razorpay checkout with instant email delivery.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.productId}
                className="flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800"
              >
                <img
                  src={item.thumbnail}
                  alt={item.title}
                  className="w-14 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-800 shrink-0 bg-white"
                />
                <div className="min-w-0 flex-grow">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {item.examType} · {item.planLabel}
                  </p>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-sm font-extrabold text-violet-700 dark:text-violet-400 tabular-nums">
                      ₹{item.planPrice}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId)}
                      className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-5 border-t border-slate-200 dark:border-slate-800 space-y-3 bg-white dark:bg-slate-900">
          {items.length > 0 && (
            <>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600 dark:text-slate-400 font-medium">Estimated Total</span>
                <span className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                  ₹{subtotal}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCheckout}
                className="w-full py-3.5 px-5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-md shadow-violet-700/20 cursor-pointer"
              >
                Proceed to Secure Checkout <ArrowRight size={16} />
              </button>
              <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1.5">
                <ShieldCheck size={13} className="text-emerald-600" /> Instant email PDF delivery via Razorpay
              </p>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};

export default CartDrawer;
