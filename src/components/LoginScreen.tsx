import React from 'react';
import logo from '../assets/atlas-logo.jpg';

interface LoginScreenProps {
  handleLogin: () => void;
  isAuthLoading: boolean;
}

export function LoginScreen({ handleLogin, isAuthLoading }: LoginScreenProps) {
  return (
    <div className="flex w-full h-screen font-sans antialiased bg-white dark:bg-brand-surface text-gray-900 dark:text-brand-on-surface">
      {/* Left Panel - Interaction */}
      <div className="flex-1 flex flex-col items-center justify-center p-8 lg:p-12 relative z-10">
        <div className="max-w-md w-full flex flex-col items-center text-center">
          <div className="w-16 h-16 bg-gray-100 dark:bg-brand-surface-container rounded-2xl flex items-center justify-center mb-10 shadow-sm border border-gray-200 dark:border-brand-outline-variant overflow-hidden">
            <img src={logo} alt="Atlas Collective Logo" className="w-full h-full object-cover" />
          </div>

          <p className="text-[16px] text-gray-700 dark:text-brand-on-surface mb-10 leading-relaxed font-medium">
            Hey I'm Atlas. Here to help you find and land a job you'll love. Let's get the admin out of the way first,
            it'll only take a minute.
          </p>

          <button
            onClick={handleLogin}
            disabled={isAuthLoading}
            className="flex items-center justify-center gap-3 bg-black hover:bg-gray-800 dark:bg-brand-primary dark:hover:bg-brand-primary/90 text-white px-8 py-3.5 rounded-full font-semibold text-[15px] hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 w-full md:w-auto min-w-[240px] shadow-sm"
          >
            {isAuthLoading ? 'Authenticating...' : 'Sign in with Google →'}
          </button>
        </div>
      </div>

      {/* Right Panel - Visual/Brand */}
      <div className="hidden lg:flex flex-1 bg-[#f4f2ec] dark:bg-brand-surface-variant items-center justify-center relative overflow-hidden">
        {/* Abstract Minimalist Geometric Graphic */}
        <div className="relative">
          <div className="w-[380px] h-[380px] border border-gray-300 dark:border-brand-outline rounded-[48px] opacity-30 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-12 transition-transform duration-1000"></div>
          <div className="w-[260px] h-[260px] border border-gray-400 dark:border-brand-outline rounded-[32px] opacity-40 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-6 transition-transform duration-700"></div>
          <div className="w-[140px] h-[140px] border-2 border-gray-900 dark:border-brand-on-surface rounded-2xl relative bg-white/40 dark:bg-brand-surface/40 backdrop-blur-sm shadow-md flex items-center justify-center p-2">
            <div className="w-full h-full bg-gray-900 dark:bg-brand-on-surface rounded-xl overflow-hidden flex items-center justify-center">
              <img src={logo} alt="Atlas Collective Logo" className="w-full h-full object-cover" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
