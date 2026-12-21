'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Menu, X, ChevronDown } from 'lucide-react';

interface NavbarProps {
  onSelectState: (state: 'CA' | 'CO') => void;
  onSelectCity: (state: 'CA' | 'CO', city: string) => void;
  onOpenModal: (modal: 'about' | 'contact' | 'privacy' | 'disclaimer') => void;
  onOpenGuide: (guide: 'sb122' | 'hb1223' | 'directpay' | 'coexemption' | 'software') => void;
  onReset: () => void;
  currentState: 'CA' | 'CO';
}

export function Navbar({
  onSelectState,
  onSelectCity,
  onOpenModal,
  onOpenGuide,
  onReset,
  currentState,
}: NavbarProps) {
  const [cityRatesOpen, setCityRatesOpen] = useState(false);
  const [guidesOpen, setGuidesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const cityDropdownRef = useRef<HTMLDivElement>(null);
  const guidesDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (cityDropdownRef.current && !cityDropdownRef.current.contains(event.target as Node)) {
        setCityRatesOpen(false);
      }
      if (guidesDropdownRef.current && !guidesDropdownRef.current.contains(event.target as Node)) {
        setGuidesOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="w-full bg-white mb-4 sm:mb-6">
      {/* Top Header Bar */}
      <div className="flex justify-between items-center pb-2.5 sm:pb-3 border-b border-slate-200 md:border-transparent">
        {/* Logo and Tagline */}
        <div className="flex flex-col md:flex-row md:items-baseline md:gap-2">
          <div className="flex items-baseline gap-2">
            <button
              onClick={onReset}
              className="font-classic-serif text-[22px] sm:text-[24px] font-bold text-slate-950 tracking-tight hover:opacity-90 transition-opacity text-left cursor-pointer"
            >
              SaaSTaxCalc.com
            </button>
            <span className="hidden md:inline text-slate-400 font-light text-[15px]">|</span>
          </div>
          <span className="text-[12px] sm:text-[13.5px] text-slate-700 font-normal">
            SaaS Sales Tax Calculator &amp; Compliance Tools
          </span>
        </div>

        {/* Desktop Top Right Links */}
        <div className="hidden md:flex items-center gap-4 text-[13px]">
          <button
            onClick={() => onOpenModal('about')}
            className="text-[#294c3a] hover:text-[#1c3529] underline font-normal cursor-pointer"
          >
            About
          </button>
          <button
            onClick={() => onOpenModal('contact')}
            className="text-[#294c3a] hover:text-[#1c3529] underline font-normal cursor-pointer"
          >
            Contact
          </button>
          <button
            onClick={() => onOpenModal('privacy')}
            className="text-[#294c3a] hover:text-[#1c3529] underline font-normal cursor-pointer"
          >
            Privacy
          </button>
          <button
            onClick={() => onOpenModal('disclaimer')}
            className="text-[#294c3a] hover:text-[#1c3529] underline font-normal cursor-pointer"
          >
            Disclaimer
          </button>
        </div>

        {/* Mobile Hamburger Button (Exact design from mobile mockup) */}
        <div className="md:hidden">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 border border-slate-300 rounded-sm text-slate-700 hover:text-slate-950 hover:bg-slate-50 transition-colors"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <div className="w-5 h-4 flex flex-col justify-between py-0.5">
                <span className="w-full h-[2px] bg-slate-700 rounded-xs"></span>
                <span className="w-full h-[2px] bg-slate-700 rounded-xs"></span>
                <span className="w-full h-[2px] bg-slate-700 rounded-xs"></span>
              </div>
            )}
          </button>
        </div>
      </div>

      {/* Desktop Navigation Box [ Home ] | [ California (SB 122) ] ... (Exact match for desktop image) */}
      <nav className="hidden md:block mt-2 border border-[#cdd6c6] rounded-xs bg-[#f7f8f6] px-3 py-2 text-[13.5px]">
        <div className="flex items-center flex-wrap gap-x-2 text-slate-500">
          <button
            onClick={onReset}
            className="text-[#294c3a] hover:text-[#1c3529] font-medium hover:bg-[#e9eee5] px-1.5 py-0.5 rounded cursor-pointer"
          >
            [ Home ]
          </button>
          <span>|</span>

          <button
            onClick={() => onSelectState('CA')}
            className={`text-[#294c3a] hover:text-[#1c3529] font-medium hover:bg-[#e9eee5] px-1.5 py-0.5 rounded cursor-pointer ${
              currentState === 'CA' ? 'bg-[#e9eee5]/80 font-semibold' : ''
            }`}
          >
            [ California (SB 122) ]
          </button>
          <span>|</span>

          <button
            onClick={() => onSelectState('CO')}
            className={`text-[#294c3a] hover:text-[#1c3529] font-medium hover:bg-[#e9eee5] px-1.5 py-0.5 rounded cursor-pointer ${
              currentState === 'CO' ? 'bg-[#e9eee5]/80 font-semibold' : ''
            }`}
          >
            [ Colorado (HB 26-1223) ]
          </button>
          <span>|</span>

          {/* City Rates Dropdown */}
          <div className="relative inline-block" ref={cityDropdownRef}>
            <button
              onClick={() => {
                setCityRatesOpen(!cityRatesOpen);
                setGuidesOpen(false);
              }}
              className="text-[#294c3a] hover:text-[#1c3529] font-medium hover:bg-[#e9eee5] px-1.5 py-0.5 rounded inline-flex items-center gap-1 cursor-pointer"
            >
              [ City Rates ▼ ]
            </button>

            {cityRatesOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-64 bg-white border border-[#96a08f] rounded-xs shadow-lg z-50 p-2 text-xs">
                <div className="font-bold text-slate-800 pb-1 mb-1 border-b border-slate-200">
                  California Cities:
                </div>
                <div className="space-y-1 mb-2">
                  {[
                    ['San Francisco', 'sample'],
                    ['Los Angeles', 'sample'],
                    ['San Jose', 'sample'],
                    ['San Diego', 'sample'],
                    ['Oakland', 'sample'],
                    ['Sacramento', 'sample'],
                  ].map(([city, rate]) => (
                    <button
                      key={city}
                      onClick={() => {
                        onSelectCity('CA', city);
                        setCityRatesOpen(false);
                      }}
                      className="w-full text-left flex justify-between px-2 py-1 hover:bg-[#e9eee5] text-slate-700 rounded cursor-pointer"
                    >
                      <span>{city}</span>
                      <span className="font-semibold text-[#294c3a]">{rate}</span>
                    </button>
                  ))}
                </div>

                <div className="font-bold text-slate-800 pb-1 mb-1 border-b border-slate-200">
                  Colorado Cities:
                </div>
                <div className="space-y-1">
                  {[
                    ['Denver', 'sample'],
                    ['Boulder', 'sample'],
                    ['Colorado Springs', 'sample'],
                    ['Aurora', 'sample'],
                  ].map(([city, rate]) => (
                    <button
                      key={city}
                      onClick={() => {
                        onSelectCity('CO', city);
                        setCityRatesOpen(false);
                      }}
                      className="w-full text-left flex justify-between px-2 py-1 hover:bg-[#e9eee5] text-slate-700 rounded cursor-pointer"
                    >
                      <span>{city}</span>
                      <span className="font-semibold text-[#294c3a]">{rate}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <span>|</span>

          {/* Guides Dropdown */}
          <div className="relative inline-block" ref={guidesDropdownRef}>
            <button
              onClick={() => {
                setGuidesOpen(!guidesOpen);
                setCityRatesOpen(false);
              }}
              className="text-[#294c3a] hover:text-[#1c3529] font-medium hover:bg-[#e9eee5] px-1.5 py-0.5 rounded inline-flex items-center gap-1 cursor-pointer"
            >
              [ Guides ▼ ]
            </button>

            {guidesOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-60 bg-white border border-[#96a08f] rounded-xs shadow-lg z-50 p-2 text-xs">
                <button
                  onClick={() => {
                    onOpenGuide('sb122');
                    setGuidesOpen(false);
                  }}
                  className="w-full text-left px-2 py-1.5 hover:bg-[#e9eee5] text-slate-700 rounded font-medium cursor-pointer"
                >
                  California SB 122 Guide
                </button>
                <button
                  onClick={() => {
                    onOpenGuide('hb1223');
                    setGuidesOpen(false);
                  }}
                  className="w-full text-left px-2 py-1.5 hover:bg-[#e9eee5] text-slate-700 rounded font-medium cursor-pointer"
                >
                  Colorado HB 26-1223 Guide
                </button>
                <button
                  onClick={() => {
                    onOpenGuide('directpay');
                    setGuidesOpen(false);
                  }}
                  className="w-full text-left px-2 py-1.5 hover:bg-[#e9eee5] text-slate-700 rounded font-medium cursor-pointer"
                >
                  $5M Direct-Pay Checker
                </button>
                <button
                  onClick={() => {
                    onOpenGuide('coexemption');
                    setGuidesOpen(false);
                  }}
                  className="w-full text-left px-2 py-1.5 hover:bg-[#e9eee5] text-slate-700 rounded font-medium cursor-pointer"
                >
                  CO Exemption Test
                </button>
                <button
                  onClick={() => {
                    onOpenGuide('software');
                    setGuidesOpen(false);
                  }}
                  className="w-full text-left px-2 py-1.5 hover:bg-[#e9eee5] text-slate-700 rounded font-medium cursor-pointer"
                >
                  Best Sales Tax Software
                </button>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Mobile Drawer Navigation (When hamburger is clicked) */}
      {mobileMenuOpen && (
        <div className="md:hidden mt-2 p-3 bg-slate-50 border border-slate-200 rounded-sm text-xs space-y-3">
          <div className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
            Navigation:
          </div>
          <div className="grid grid-cols-2 gap-2 text-[#294c3a] font-medium">
            <button
              onClick={() => {
                onReset();
                setMobileMenuOpen(false);
              }}
              className="text-left py-1 hover:underline"
            >
              • Home
            </button>
            <button
              onClick={() => {
                onSelectState('CA');
                setMobileMenuOpen(false);
              }}
              className="text-left py-1 hover:underline"
            >
              • California (SB 122)
            </button>
            <button
              onClick={() => {
                onSelectState('CO');
                setMobileMenuOpen(false);
              }}
              className="text-left py-1 hover:underline"
            >
              • Colorado (HB 26-1223)
            </button>
          </div>

          <div className="font-bold text-slate-900 uppercase tracking-wider text-[11px] pt-1">
            Compliance Guides:
          </div>
          <div className="space-y-1.5 text-[#294c3a]">
            <button
              onClick={() => {
                onOpenGuide('sb122');
                setMobileMenuOpen(false);
              }}
              className="block w-full text-left hover:underline"
            >
              • California SB 122 Statutory Guide
            </button>
            <button
              onClick={() => {
                onOpenGuide('hb1223');
                setMobileMenuOpen(false);
              }}
              className="block w-full text-left hover:underline"
            >
              • Colorado HB 26-1223 Guide
            </button>
            <button
              onClick={() => {
                onOpenGuide('directpay');
                setMobileMenuOpen(false);
              }}
              className="block w-full text-left hover:underline"
            >
              • $5M Single-Buyer Direct-Pay Checker
            </button>
            <button
              onClick={() => {
                onOpenGuide('coexemption');
                setMobileMenuOpen(false);
              }}
              className="block w-full text-left hover:underline"
            >
              • Colorado Negotiated Exemption Test
            </button>
          </div>

          <div className="pt-2 border-t border-slate-200 flex flex-wrap gap-3 text-slate-600">
            <button
              onClick={() => {
                onOpenModal('about');
                setMobileMenuOpen(false);
              }}
              className="hover:text-[#294c3a] underline"
            >
              About
            </button>
            <button
              onClick={() => {
                onOpenModal('contact');
                setMobileMenuOpen(false);
              }}
              className="hover:text-[#294c3a] underline"
            >
              Contact
            </button>
            <button
              onClick={() => {
                onOpenModal('privacy');
                setMobileMenuOpen(false);
              }}
              className="hover:text-[#294c3a] underline"
            >
              Privacy Policy
            </button>
            <button
              onClick={() => {
                onOpenModal('disclaimer');
                setMobileMenuOpen(false);
              }}
              className="hover:text-[#294c3a] underline"
            >
              Disclaimer
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
