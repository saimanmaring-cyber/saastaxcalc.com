'use client';

import React from 'react';

interface FooterProps {
  onOpenModal: (modal: 'about' | 'contact' | 'privacy' | 'disclaimer') => void;
}

export function Footer({ onOpenModal }: FooterProps) {
  return (
    <footer className="w-full border-t border-[#cdd6c6] pt-3 pb-8 text-[12.5px] text-slate-700">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
        <div>
          © 2027 SaaSTaxCalc.com — SaaS sales tax calculator and educational resources.
        </div>

        <div className="flex items-center gap-2 text-slate-500">
          <button
            onClick={() => onOpenModal('about')}
            className="text-[#294c3a] hover:text-[#1c3529] underline cursor-pointer"
          >
            About
          </button>
          <span>|</span>
          <button
            onClick={() => onOpenModal('contact')}
            className="text-[#294c3a] hover:text-[#1c3529] underline cursor-pointer"
          >
            Contact
          </button>
          <span>|</span>
          <button
            onClick={() => onOpenModal('privacy')}
            className="text-[#294c3a] hover:text-[#1c3529] underline cursor-pointer"
          >
            Privacy Policy
          </button>
          <span>|</span>
          <button
            onClick={() => onOpenModal('disclaimer')}
            className="text-[#294c3a] hover:text-[#1c3529] underline cursor-pointer"
          >
            Disclaimer
          </button>
        </div>
      </div>
    </footer>
  );
}
