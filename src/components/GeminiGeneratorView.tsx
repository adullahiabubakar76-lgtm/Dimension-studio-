import React, { useState } from 'react';
import { Clock, Sparkles } from 'lucide-react';
import {
  GEMINI_ASPECT_RATIOS,
  GeminiAspectRatio,
  GeminiImageSize,
} from '../types/studio';

interface GeminiGeneratorViewProps {
  onSendToResizer?: (imageUrl: string, suggestedName: string) => void;
}

const PROMPT_SUGGESTIONS = [
  'Minimalist Nordic living room overlooking a misty fjord, soft daylight, architectural photography',
  'Studio macro shot of matte sage ceramic headphones on brushed limestone, soft rim lighting',
  'Dramatic panoramic alpine ridge at sunrise above low clouds, 35mm medium format film look',
  'Editorial portrait of an artisan potter in a sunlit clay studio, shallow depth of field',
];

export const GeminiGeneratorView: React.FC<GeminiGeneratorViewProps> = () => {
  const [prompt, setPrompt] = useState<string>(PROMPT_SUGGESTIONS[0]);
  const [aspectRatio, setAspectRatio] = useState<GeminiAspectRatio>('16:9');
  const [imageSize, setImageSize] = useState<GeminiImageSize>('1K');

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 sm:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Preview Controls Column */}
        <div className="lg:col-span-5 bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 space-y-6">
          <div className="space-y-1.5">
            <div className="text-xs font-mono font-medium text-[#2563EB] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Coming Soon · Pro Studio Feature
            </div>
            <h1 className="text-lg font-semibold text-[#18181B]">
              AI Aspect-Ratio Image Generator
            </h1>
            <p className="text-xs text-[#71717A] leading-relaxed">
              Generate high-resolution artwork natively in any of 8 aspect ratios and send it straight into the Auto Resizer. This feature is launching soon as part of our upcoming Pro Studio release.
            </p>
          </div>

          <div className="border border-[#E4E4E7] bg-[#FAFAFA] rounded-lg p-3.5 text-xs text-[#52525B] leading-relaxed">
            All core studio tools—Auto Resizer, Passport &amp; ID Sheets, Contact Sheet, Offline Backdrop Cleanup, HTML Link Export, and Refer &amp; Earn—are completely free and ready to use today. Invite friends in <strong className="text-[#18181B]">Refer &amp; Earn</strong> to collect credits ahead of launch.
          </div>

          {/* Prompt Preview */}
          <div>
            <label
              htmlFor="gemini-prompt"
              className="block text-xs font-medium text-[#3F3F46] mb-2"
            >
              Scene Prompt Preview
            </label>
            <textarea
              id="gemini-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe the subject, lighting, lens, and composition..."
              className="w-full px-3.5 py-2.5 text-sm border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB] resize-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PROMPT_SUGGESTIONS.map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPrompt(sample)}
                  className="text-[11px] text-[#52525B] hover:text-[#18181B] bg-[#F4F4F5] hover:bg-[#E4E4E7] px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                >
                  Preset {idx + 1}
                </button>
              ))}
            </div>
          </div>

          {/* 8 Aspect Ratios Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-[#3F3F46]">
                Supported Aspect Ratios
              </label>
              <span className="text-xs font-mono tabular-nums text-[#2563EB]">
                {aspectRatio}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {GEMINI_ASPECT_RATIOS.map((item) => {
                const isSelected = aspectRatio === item.value;
                const maxDim = 20;
                const scale = Math.min(maxDim / item.w, maxDim / item.h);
                const boxW = Math.max(5, Math.round(item.w * scale));
                const boxH = Math.max(5, Math.round(item.h * scale));

                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setAspectRatio(item.value)}
                    title={item.usage}
                    className={`p-2.5 rounded-lg border text-center transition-colors flex flex-col items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#1D4ED8]'
                        : 'border-[#E4E4E7] bg-white hover:border-[#A1A1AA] text-[#3F3F46]'
                    }`}
                  >
                    <div className="h-6 flex items-center justify-center">
                      <span
                        style={{ width: `${boxW}px`, height: `${boxH}px` }}
                        className={`block rounded-[2px] border-[1.5px] ${
                          isSelected
                            ? 'border-[#2563EB] bg-[#2563EB]/15'
                            : 'border-[#71717A] bg-[#F4F4F5]'
                        }`}
                      />
                    </div>
                    <span className="text-xs font-mono font-medium tabular-nums">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#71717A] mt-2">
              {GEMINI_ASPECT_RATIOS.find((r) => r.value === aspectRatio)?.usage}
            </p>
          </div>

          {/* Resolution Preview */}
          <div>
            <label className="block text-xs font-medium text-[#3F3F46] mb-2">
              Planned Output Resolutions
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
              {(['1K', '2K', '4K'] as GeminiImageSize[]).map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setImageSize(size)}
                  className={`py-1.5 px-3 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    imageSize === size
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled
            className="w-full min-h-[44px] py-2.5 px-4 text-xs font-medium bg-[#F4F4F5] text-[#71717A] border border-[#E4E4E7] rounded-lg cursor-not-allowed inline-flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-[#A1A1AA]" />
            AI Image Generator · Coming Soon
          </button>
        </div>

        {/* Output Preview Stage */}
        <section className="lg:col-span-7 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[#18181B]">
                Composition Frame Preview
              </h2>
              <p className="text-xs text-[#71717A] font-mono tabular-nums mt-0.5">
                Selected {aspectRatio} · {imageSize} · Launching soon
              </p>
            </div>
          </div>

          <div className="checker-grid min-h-[460px] p-8 flex items-center justify-center">
            <div className="text-center max-w-sm space-y-3">
              <div
                style={{
                  aspectRatio: aspectRatio.replace(':', ' / '),
                }}
                className="w-44 max-h-48 mx-auto border-2 border-dashed border-[#D4D4D8] rounded-lg bg-white/80 flex items-center justify-center"
              >
                <span className="text-xs font-mono tabular-nums text-[#71717A]">
                  {aspectRatio}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-[#18181B]">
                AI Generation Coming Soon
              </h3>
              <p className="text-xs text-[#71717A] leading-relaxed">
                This studio upgrade is planned for a future release. Meanwhile, upload your own photos in the Auto Resizer or Studio Lab to resize, proof, print, and generate hosted links right away.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
