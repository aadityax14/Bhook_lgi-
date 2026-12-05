import React, { useState } from 'react';
import {
  MapPin,
  ShoppingBag,
  Bell,
  ChevronDown,
  User
} from 'lucide-react';

import { useCart } from '../../context/CartContext';
import { useNotification } from '../../context/NotificationContext';
import { useAuth } from '../../context/AuthContext';
import { useOrder } from '../../context/OrderContext';
import { visibleUnreadCount } from '../../utils/notifications';

import LoginModal from './LoginModal';
import { api } from '../../services/api';
import MyOrdersModal from '../orders/MyOrdersModal';
import { useBackStep } from '../../utils/backNavigation';

export default function Header({
  onOpenCart,
  onOpenNotifications,
  onLogoClick,
  onWorkWithBhookLgi,
  onOpenMyOrders,
  onOpenProfile
}) {
  const { itemsCount, feeSettings } = useCart();
  // Set by the admin in Inventory → Kitchen status
  const kitchenOpen = feeSettings?.kitchenOpen !== false;
  const { notifications } = useNotification();
  const { myOrders } = useOrder();

  // Only unseen notifications that are actually shown in the list
  // (delivered-order updates are hidden there, so not counted here).
  const unreadCount = visibleUnreadCount(notifications, myOrders);

  // Authentication comes from AuthContext.
  const {
    user,
    updateUser,
    isAuthenticated,
    authLoading,
    logout,
    isAdmin,
    isStaff,
    setIsAdminView
  } = useAuth();

  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showMyOrders, setShowMyOrders] = useState(false);

  // Phone Back button closes these popups instead of leaving the site.
  useBackStep(showLocationModal, () => setShowLocationModal(false));
  useBackStep(showLogin, () => setShowLogin(false));
  useBackStep(showProfile, () => setShowProfile(false));
  useBackStep(showMyOrders, () => setShowMyOrders(false));

  const HOSTELS = ['GS12', 'GS11', 'GH1', 'GH2', 'GH3', 'GH4', 'Other'];

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-gray-100 shadow-sm transition-all">

        <div className="max-w-4xl mx-auto px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2">

          {/* Brand Logo */}
          <button
            onClick={onLogoClick}
            className="flex items-center gap-2 group text-left transition-transform active:scale-95"
          >
            <div className="w-10 h-10 rounded-2xl bg-brand-yellow flex items-center justify-center shadow-md group-hover:rotate-6 transition-transform">
              <span className="small logo">
                <img
                  src="bhook_lgi logo no bg.png"
                  alt="Bhook_Lgi logo"
                />
              </span>
            </div>

            <div>
              <div className="flex items-center font-black text-xl leading-none text-brand-black tracking-tight">
                Bhook<span className="text-brand-yellow">_</span>Lgi
              </div>
            </div>
          </button>

          {/* Center Location Pill */}
          <button
            onClick={() => setShowLocationModal(true)}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-yellowLight border border-brand-yellow/30 text-xs font-semibold text-brand-black hover:bg-brand-yellow/20 transition-all shadow-xs"
          >
            <MapPin className="w-5 h-5 text-brand-yellow" />

            <span>
              Delivering to {user?.hostel || 'Select Hostel'}, Room{' '}
              {user?.roomNumber || 'Select Room'}
            </span>

            <ChevronDown className="w-3 h-6 text-gray-400" />
          </button>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2">

            {/* Notifications Bell */}
            <button
              onClick={onOpenNotifications}
              className="relative p-2 rounded-xl text-brand-black hover:bg-gray-100 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-6 h-6 text-gray-700" />

              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-brand-chili text-white text-[10px] font-black rounded-full flex items-center justify-center animate-pulse">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Cart Button */}
            <button
              onClick={onOpenCart}
              className="relative hidden sm:flex items-center gap-2 bg-brand-yellow hover:bg-brand-yellowHover text-brand-black px-3 py-1.5 rounded-2xl font-bold text-sm shadow-yellow-glow transition-all active:scale-95 hover:scale-105"
            >
              <ShoppingBag className="w-6 h-6" />

              <span className="hidden xs:inline">Cart</span>

              {itemsCount > 0 && (
                <span className="bg-brand-black text-brand-yellow text-xs font-black px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                  {itemsCount}
                </span>
              )}
            </button>

            {/* Authentication Button / Profile */}
            {authLoading ? (
              <div className="h-10 w-10 rounded-full bg-gray-100 animate-pulse" />
            ) : isAuthenticated ? (

              // Logged-in Profile menu (My Profile, My Orders, Logout…)
              <div className="relative">

                <button
                  onClick={() => setShowProfile(prev => !prev)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-yellow text-brand-black hover:scale-105 transition-all"
                  aria-label="Open profile menu"
                >
                  <User className="w-5 h-5" />
                </button>

                {showProfile && (
                  <div className="absolute right-0 top-12 w-52 rounded-2xl bg-white p-2 shadow-xl border border-gray-100 z-50">

                    {/* Admin only (role confirmed by the server) */}
                    {isAdmin && (
                      <button
                        onClick={() => {
                          setShowProfile(false);
                          setIsAdminView(true);
                        }}
                        className="w-full rounded-xl px-4 py-3 text-left font-black hover:bg-brand-yellow/20"
                      >
                        🛠️ Admin Dashboard
                      </button>
                    )}

                    {/* My Profile (customer & admin accounts) */}
                    {!isStaff && (
                      <button
                        onClick={() => {
                          setShowProfile(false);
                          if (onOpenProfile) onOpenProfile();
                        }}
                        className="w-full rounded-xl px-4 py-3 text-left font-semibold hover:bg-gray-100"
                      >
                        👤 My Profile
                      </button>
                    )}

                    {isStaff && (
                      <div className="px-4 py-2 text-xs text-gray-500">
                        <span className="font-mono font-bold text-brand-black">{user?.loginId}</span> · off duty
                      </div>
                    )}

                    {/* My Orders */}
                    <button
                      onClick={() => {
                        setShowProfile(false);

                        if (onOpenMyOrders) {
                          onOpenMyOrders();
                        } else {
                          setShowMyOrders(true);
                        }
                      }}
                      className="w-full rounded-xl px-4 py-3 text-left font-semibold hover:bg-gray-100"
                    >
                      📦 My Orders
                    </button>

                    {/* Work with Bhook_Lgi */}
                    <button
                      onClick={() => {
                        setShowProfile(false);

                        if (onWorkWithBhookLgi) {
                          onWorkWithBhookLgi();
                        }
                      }}
                      className="w-full rounded-xl px-4 py-3 text-left font-semibold hover:bg-gray-100"
                    >
                      🚀 Work with Bhook_Lgi
                    </button>

                    {/* Logout */}
                    <button
                      onClick={() => {
                        logout();
                        setShowProfile(false);
                      }}
                      className="w-full rounded-xl px-4 py-3 text-left font-semibold text-red-500 hover:bg-red-50"
                    >
                      🚪 Logout
                    </button>

                  </div>
                )}
              </div>

            ) : (

              // Not logged in
              <button
                onClick={() => setShowLogin(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-full bg-brand-yellow text-brand-black text-sm font-bold hover:scale-105 transition-all"
              >
                <User className="w-4 h-4" />
                <span>Sign In</span>
              </button>
            )}

          </div>
        </div>

        {/* Mobile Location Sub-bar */}
        <div className="sm:hidden px-4 py-1.5 bg-brand-yellowLight/60 border-t border-brand-yellow/10 flex items-center justify-between text-xs">

          <button
            onClick={() => setShowLocationModal(true)}
            className="flex items-center gap-1.5 font-medium text-gray-700"
          >
            <MapPin className="w-3 h-3 text-brand-yellow" />

            <span>
              Delivering to:{' '}
              <strong className="text-brand-black">
                {user?.hostel || 'Select Hostel'}, Room{' '}
                {user?.roomNumber || 'Select Room'}
              </strong>
            </span>

            <ChevronDown className="w-3 h-3 text-gray-400" />
          </button>

          {kitchenOpen ? (
            <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full">
              🟢 Kitchen Open
            </span>
          ) : (
            <span className="text-[11px] font-bold text-red-600 bg-red-50 px-1.5 py-0.5 rounded-full">
              🔴 Kitchen Closed
            </span>
          )}
        </div>
      </header>

      {/* Quick Location Change Modal */}
      {showLocationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm animate-fade-in">

          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-gray-100 animate-bounce-in">

            <h3 className="font-extrabold text-lg text-brand-black mb-1">
              Set Delivery Hostel
            </h3>

            <p className="text-xs text-gray-500 mb-4">
              Orders will be brought directly to your hostel room.
            </p>

            <div className="space-y-4">

              {/* Select Hostel */}
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">
                  Select Hostel
                </label>

                <div className="grid grid-cols-4 gap-2">
                  {HOSTELS.map(h => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => updateUser({ hostel: h })}
                      className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                        user?.hostel === h
                          ? 'bg-brand-yellow text-brand-black border-brand-yellow shadow-xs'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>

              {/* Room Number */}
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">
                  Room Number
                </label>

                <input
                  type="text"
                  value={user?.roomNumber || ''}
                  onChange={(e) =>
                    updateUser({ roomNumber: e.target.value })
                  }
                  placeholder="e.g. 312 or 405-B"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-brand-yellow"
                />
              </div>

              <button
                type="button"
                onClick={async () => {
                  setShowLocationModal(false);

                  // Signed-in customers: remember it on their profile.
                  if (isAuthenticated && !isAdmin && !isStaff && user?.hostel && user?.roomNumber?.trim()) {
                    try {
                      const res = await api.updateProfile({
                        hostel: user.hostel,
                        roomNumber: user.roomNumber,
                      });
                      if (res?.user) updateUser(res.user);
                    } catch (err) {
                      console.warn('Could not save delivery address:', err.message);
                    }
                  }
                }}
                className="w-full py-2.5 bg-brand-black text-brand-yellow font-bold text-sm rounded-xl hover:bg-gray-800 transition-colors shadow-sm"
              >
                Done
              </button>

            </div>
          </div>
        </div>
      )}

      {/* Login Modal */}
      {showLogin && (
        <LoginModal
          onClose={() => setShowLogin(false)}
        />
      )}

      {/* My Orders Modal */}
      {showMyOrders && (
        <MyOrdersModal
          isOpen={showMyOrders}
          onClose={() => setShowMyOrders(false)}
        />
      )}
    </>
  );
}