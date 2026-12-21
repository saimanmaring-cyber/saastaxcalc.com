'use client';

import React from 'react';
import caRates from '@/data/ca_rates.json';
import coRates from '@/data/co_rates.json';

function formatCityRate(
  rates: Array<{ city: string; totalRate: number }>,
  city: string
): string {
  const match = rates.find((r) => r.city === city);
  if (!match) return '';
  const pct = (match.totalRate * 100).toFixed(3).replace(/0+$/, '');
  return pct.endsWith('.') ? `${pct}00%` : `${pct.split('.')[1]?.length === 1 ? `${pct}0` : pct}%`;
}

interface BottomCardsProps {
  onSelectState: (state: 'CA' | 'CO') => void;
  onSelectCity: (state: 'CA' | 'CO', city: string) => void;
  onOpenGuide: (guide: 'sb122' | 'hb1223' | 'directpay' | 'coexemption' | 'software') => void;
}

export function BottomCards({
  onSelectState,
  onSelectCity,
  onOpenGuide,
}: BottomCardsProps) {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCityClick = (state: 'CA' | 'CO', city: string) => {
    onSelectCity(state, city);
    scrollToTop();
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 mb-8">
      {/* CARD 1: Quick Links */}
      <div className="md:col-span-3.5 lg:col-span-3.5 border border-[#94a3b8] rounded-xs bg-white shadow-xs overflow-hidden flex flex-col">
        <div className="bg-[#f1f5f9] px-4 py-2 border-b border-[#cbd5e1]">
          <h3 className="font-bold text-[14.5px] text-[#0f172a] tracking-tight">
            Quick Links
          </h3>
        </div>
        <div className="p-4 text-[13px] text-slate-800 space-y-2.5 flex-1">
          <ul className="space-y-2">
            <li className="flex items-start gap-2">
              <span className="text-slate-900">•</span>
              <button
                onClick={() => {
                  onSelectState('CA');
                  scrollToTop();
                }}
                className="text-blue-700 hover:text-blue-900 underline text-left cursor-pointer"
              >
                California SaaS Sales Tax Calculator
              </button>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-slate-900">•</span>
              <button
                onClick={() => {
                  onSelectState('CO');
                  scrollToTop();
                }}
                className="text-blue-700 hover:text-blue-900 underline text-left cursor-pointer"
              >
                Colorado SaaS Sales Tax Calculator
              </button>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-slate-900">•</span>
              <button
                onClick={() => onOpenGuide('directpay')}
                className="text-blue-700 hover:text-blue-900 underline text-left cursor-pointer"
              >
                SB 122 – $5M Direct-Pay Checker
              </button>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-slate-900">•</span>
              <button
                onClick={() => onOpenGuide('coexemption')}
                className="text-blue-700 hover:text-blue-900 underline text-left cursor-pointer"
              >
                CO Negotiated License Exemption Test
              </button>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-slate-900">•</span>
              <button
                onClick={() => onOpenGuide('software')}
                className="text-blue-700 hover:text-blue-900 underline text-left cursor-pointer"
              >
                Best Sales Tax Software (CA &amp; CO)
              </button>
            </li>
          </ul>
        </div>
      </div>

      {/* CARD 2: Popular City Calculators */}
      <div className="md:col-span-5 lg:col-span-5 border border-[#94a3b8] rounded-xs bg-white shadow-xs overflow-hidden flex flex-col">
        <div className="bg-[#f1f5f9] px-4 py-2 border-b border-[#cbd5e1]">
          <h3 className="font-bold text-[14.5px] text-[#0f172a] tracking-tight">
            Popular City Calculators
          </h3>
        </div>
        <div className="p-4 text-[13px] text-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
          {/* Subcolumn California */}
          <div>
            <div className="font-bold text-[13.5px] text-slate-900 mb-2">
              California
            </div>
            <ul className="space-y-1.5">
              {[
                'San Francisco',
                'Los Angeles',
                'San Jose',
                'San Diego',
                'Oakland',
                'Sacramento',
              ].map((city) => (
                <li key={city} className="flex items-start gap-1.5">
                  <span className="text-slate-900">•</span>
                  <button
                    onClick={() => handleCityClick('CA', city)}
                    className="text-blue-700 hover:text-blue-900 underline text-left cursor-pointer"
                  >
                    {city} ({formatCityRate(caRates, city)})
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Subcolumn Colorado */}
          <div className="sm:border-l sm:border-slate-200 sm:pl-4">
            <div className="font-bold text-[13.5px] text-slate-900 mb-2">
              Colorado
            </div>
            <ul className="space-y-1.5">
              {[
                'Denver',
                'Boulder',
                'Colorado Springs',
                'Aurora',
              ].map((city) => (
                <li key={city} className="flex items-start gap-1.5">
                  <span className="text-slate-900">•</span>
                  <button
                    onClick={() => handleCityClick('CO', city)}
                    className="text-blue-700 hover:text-blue-900 underline text-left cursor-pointer"
                  >
                    {city} ({formatCityRate(coRates, city)})
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* CARD 3: Key Thresholds (2027) */}
      <div className="md:col-span-3.5 lg:col-span-3.5 border border-[#94a3b8] rounded-xs bg-white shadow-xs overflow-hidden flex flex-col">
        <div className="bg-[#f1f5f9] px-4 py-2 border-b border-[#cbd5e1]">
          <h3 className="font-bold text-[14.5px] text-[#0f172a] tracking-tight">
            Key Thresholds (2027)
          </h3>
        </div>
        <div className="p-4 text-[12.5px] text-slate-800 flex-1 flex flex-col justify-center">
          <div className="border border-[#cbd5e1] rounded-xs overflow-hidden">
            <table className="w-full border-collapse text-left">
              <tbody>
                <tr className="border-b border-[#cbd5e1]">
                  <td className="py-1.5 px-2.5 font-bold text-slate-900 border-r border-[#cbd5e1] bg-slate-50/40 w-1/2">
                    CA Economic Nexus
                  </td>
                  <td className="py-1.5 px-2.5 text-slate-800">
                    $500,000 / year
                  </td>
                </tr>
                <tr className="border-b border-[#cbd5e1]">
                  <td className="py-1.5 px-2.5 font-bold text-slate-900 border-r border-[#cbd5e1] bg-slate-50/40">
                    CA Direct-Pay (HCVT)
                  </td>
                  <td className="py-1.5 px-2.5 text-slate-800">
                    &gt; $5,000,000 (single buyer)
                  </td>
                </tr>
                <tr className="border-b border-[#cbd5e1]">
                  <td className="py-1.5 px-2.5 font-bold text-slate-900 border-r border-[#cbd5e1] bg-slate-50/40">
                    CO Economic Nexus
                  </td>
                  <td className="py-1.5 px-2.5 text-slate-800">
                    $100,000 / year
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-2.5 font-bold text-slate-900 border-r border-[#cbd5e1] bg-slate-50/40">
                    CO Negotiated License
                  </td>
                  <td className="py-1.5 px-2.5 text-slate-800">
                    Individually negotiated (exempt)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
