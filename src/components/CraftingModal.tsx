import React, { useState } from 'react';
import { CRAFTING_RECIPES, canCraft } from '../game/rules';
import type { CraftingRecipe, ResourceBag } from '../game/types';

interface CraftingModalProps {
  resources: ResourceBag;
  onCraft: (recipe: CraftingRecipe) => void;
  onClose: () => void;
}

export const CraftingModal: React.FC<CraftingModalProps> = ({
  resources,
  onCraft,
  onClose,
}) => {
  const [category, setCategory] = useState<'All' | CraftingRecipe['category']>('All');
  const filtered =
    category === 'All'
      ? CRAFTING_RECIPES
      : CRAFTING_RECIPES.filter((r) => r.category === category);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-label="Crafting Workbench"
        className="w-full max-w-2xl bg-[#16191d] border border-[#ebe6dd]/20 shadow-2xl flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#ebe6dd]/15 bg-[#121417]">
          <div>
            <h2 className="text-base font-black uppercase tracking-widest text-[#ebe6dd]">
              Field Crafting Workbench
            </h2>
            <p className="text-xs text-[#989389]">
              Press Tab to close · Crafted items equip directly to your hotbar
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-[#24292e] hover:bg-[#31383f] text-xs font-bold uppercase tracking-wider text-[#ebe6dd] border border-[#ebe6dd]/20 cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1.5 px-5 py-3 border-b border-[#ebe6dd]/10 bg-[#14171a]">
          {(['All', 'Tools', 'Weapons', 'Building', 'Medical'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider border cursor-pointer ${
                category === cat
                  ? 'bg-[#cd412b] border-[#e6543c] text-[#ebe6dd]'
                  : 'bg-[#1c2024] border-[#ebe6dd]/15 text-[#989389] hover:text-[#ebe6dd]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Recipe List */}
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto oxide-scroll">
          {filtered.map((recipe) => {
            const affordable = canCraft(resources, recipe);
            return (
              <div
                key={recipe.id}
                className="p-3.5 bg-[#1c2024] border border-[#ebe6dd]/15 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[#ebe6dd]">{recipe.name}</span>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-[#121417] text-[#d98a2b] border border-[#d98a2b]/30">
                      {recipe.category}
                    </span>
                  </div>
                  <p className="text-xs text-[#989389] mt-1">
                    {recipe.roleHint} · Yields x{recipe.amount}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-2.5 text-[11px] tabular-nums">
                    {Object.entries(recipe.cost).map(([resKey, amt]) => {
                      const have = resources[resKey as keyof ResourceBag] ?? 0;
                      const ok = have >= (amt ?? 0);
                      return (
                        <span
                          key={resKey}
                          className={`px-2 py-0.5 border ${
                            ok
                              ? 'border-[#6b8e4e]/40 text-[#a8cc8c] bg-[#6b8e4e]/10'
                              : 'border-[#cd412b]/40 text-[#f28b79] bg-[#cd412b]/10'
                          }`}
                        >
                          {amt} {resKey} ({have})
                        </span>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!affordable}
                  onClick={() => onCraft(recipe)}
                  className={`w-full py-2 text-xs font-extrabold uppercase tracking-widest border transition-colors ${
                    affordable
                      ? 'bg-[#cd412b] hover:bg-[#e04b33] border-[#e6543c] text-[#ebe6dd] cursor-pointer'
                      : 'bg-[#14171a] border-[#ebe6dd]/10 text-[#989389]/50 cursor-not-allowed'
                  }`}
                >
                  {affordable ? `Craft ${recipe.name}` : 'Insufficient Resources'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
