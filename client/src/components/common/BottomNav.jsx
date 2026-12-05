import { UtensilsCrossed, Search, Gift, Clock, ShoppingBag } from 'lucide-react';

import { useCart } from '../../context/CartContext';
import { useOrder } from '../../context/OrderContext';
import { useAuth } from '../../context/AuthContext';

/*
 * Phone bottom menu:  Menu · Search · Zuxu · Orders · Cart
 * The chosen button shows by its icon glowing (yellow; Zuxu glows
 * baby pink). The text stays the same.
 */
export default function BottomNav({
  activeTab,
  setActiveTab,
  onOpenCart,
  onOpenZuxu,
  // true while the Zuxu shop is open
  isZuxuActive = false,
  // true while the cart drawer is open
  isCartActive = false
}) {
  const { itemsCount } = useCart();
  const { activeOrder } = useOrder();
  const { isAdminView, setIsAdminView } = useAuth();

  // Only one button glows.
  const somethingElseOpen = isAdminView || isZuxuActive || isCartActive;
  const isOn = (...tabs) => !somethingElseOpen && tabs.includes(activeTab);

  const isOrderActive =
    activeOrder &&
    ['placed', 'accepted', 'preparing', 'ready', 'out_for_delivery'].includes(activeOrder.status);

  const buttonClass = 'relative flex flex-1 flex-col items-center py-1 px-1 text-gray-500 font-semibold';

  // Glowing icon for the chosen button
  const iconClass = (on, color = 'yellow') =>
    `w-[22px] h-[22px] transition-all duration-200 ${
      on
        ? color === 'pink'
          ? 'text-pink-400 stroke-[2.5] drop-shadow-[0_0_8px_rgba(244,114,182,0.95)]'
          : 'text-brand-yellow stroke-[2.5] drop-shadow-[0_0_8px_rgba(255,184,0,0.95)]'
        : ''
    }`;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-lg border-t border-gray-100 py-1.5 px-2 shadow-[0_-4px_20px_rgba(0,0,0,0.05)] sm:hidden">
      <div className="flex items-center justify-between max-w-md mx-auto">

        {/* MENU */}
        <button
          onClick={() => {
            setIsAdminView(false);
            setActiveTab('home');
          }}
          aria-current={isOn('home', 'menu') ? 'page' : undefined}
          className={buttonClass}
        >
          <UtensilsCrossed className={iconClass(isOn('home', 'menu'))} />
          <span className="text-[10px] mt-0.5">Menu</span>
        </button>

        {/* SEARCH */}
        <button
          onClick={() => {
            setIsAdminView(false);
            setActiveTab('search');
          }}
          aria-current={isOn('search') ? 'page' : undefined}
          className={buttonClass}
        >
          <Search className={iconClass(isOn('search'))} />
          <span className="text-[10px] mt-0.5">Search</span>
        </button>

        {/* ZUXU */}
        <button
          onClick={() => {
            setIsAdminView(false);
            onOpenZuxu?.();
          }}
          aria-current={isZuxuActive ? 'page' : undefined}
          className={buttonClass}
        >
          <div className="relative">
            <Gift className={iconClass(isZuxuActive && !isCartActive, 'pink')} />
            <span className="absolute -top-2 -right-2 text-[8px]">✨</span>
          </div>
          <span className="text-[10px] mt-0.5">Zuxu</span>
        </button>

        {/* ORDERS */}
        <button
          onClick={() => {
            setIsAdminView(false);
            setActiveTab('orders');
          }}
          aria-current={isOn('orders', 'all-orders') ? 'page' : undefined}
          className={buttonClass}
        >
          <div className="relative">
            <Clock className={iconClass(isOn('orders', 'all-orders'))} />
            {isOrderActive && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-brand-yellow rounded-full ring-2 ring-white animate-ping" />
            )}
          </div>
          <span className="text-[10px] mt-0.5">Orders</span>
        </button>

        {/* CART */}
        <button
          onClick={onOpenCart}
          aria-current={isCartActive ? 'page' : undefined}
          className={buttonClass}
        >
          <div className="relative">
            <ShoppingBag className={iconClass(isCartActive)} />
            {itemsCount > 0 && (
              <span className="absolute -top-1.5 -right-2 bg-brand-yellow text-brand-black text-[9px] font-black min-w-4 h-4 px-1 rounded-full flex items-center justify-center shadow-xs">
                {itemsCount}
              </span>
            )}
          </div>
          <span className="text-[10px] mt-0.5">Cart</span>
        </button>

      </div>
    </nav>
  );
}
