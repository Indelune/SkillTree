import React from 'react';
import { FeatDetail } from '../types/skillTree';

interface FeatTooltipContentProps {
  detail: FeatDetail;
  accentColor: string;
  previewOnly?: boolean;
  hintText?: string;
}

function renderFormattedInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const FeatTooltipContent: React.FC<FeatTooltipContentProps> = ({
  detail,
  accentColor,
  previewOnly = false,
  hintText,
}) => {
  if (previewOnly) {
    return (
      <div className="mt-2 space-y-2 text-[12.5px] leading-relaxed text-slate-300">
        <p className="italic text-slate-300/90">{detail.intro}</p>
        <div className="pt-1.5 border-t border-white/[0.08] text-[11.5px] text-slate-500">
          {hintText ?? 'Unlock to reveal the full feat description.'}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-2 text-[12.5px] leading-relaxed text-slate-300">
      <p className="italic text-slate-400">{detail.intro}</p>

      {detail.featureTitle && (
        <div className="pt-1 border-t border-white/[0.08]">
          <h4
            className="font-display text-xs font-semibold tracking-wide"
            style={{ color: accentColor }}
          >
            {detail.featureTitle}
          </h4>
        </div>
      )}

      {detail.paragraphs.map((paragraph, idx) => (
        <p key={idx}>{renderFormattedInline(paragraph)}</p>
      ))}

      {detail.bullets && detail.bullets.length > 0 && (
        <ul className="space-y-1 pl-3.5 list-disc marker:text-slate-500">
          {detail.bullets.map((bullet, idx) => (
            <li key={idx}>
              <strong className="font-semibold text-slate-100">{bullet.label}:</strong>{' '}
              {renderFormattedInline(bullet.text)}
            </li>
          ))}
        </ul>
      )}

      {detail.note && (
        <div className="mt-2 rounded-md bg-white/[0.04] border border-white/[0.08] px-2.5 py-2 text-[12px] text-slate-300">
          <p className="font-semibold text-slate-200 mb-0.5">{detail.note.title}</p>
          <p className="text-slate-400">{renderFormattedInline(detail.note.body)}</p>
        </div>
      )}
    </div>
  );
};
