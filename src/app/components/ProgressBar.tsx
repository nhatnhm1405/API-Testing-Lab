import { X, Zap } from "lucide-react";
import { motion } from "motion/react";

interface ProgressBarProps {
  total: number;
  completed: number;
  streak: number;
  label?: string;
  onClose?: () => void;
}

export function ProgressBar({ total, completed, streak, label, onClose }: ProgressBarProps) {
  const safeTotal = Math.max(1, total);
  const safeCompleted = Math.min(Math.max(0, completed), safeTotal);
  const progress = safeCompleted / safeTotal;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', height: '44px' }}>
      <button
        aria-label="Back to lesson path"
        onClick={onClose}
        style={{
          width: 36, height: 36, border: 'none', background: 'transparent',
          cursor: 'pointer', borderRadius: '50%',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#A7A3AD', transition: 'background .15s, color .15s', flexShrink: 0,
        }}
        onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = '#F2EFEA'; (e.currentTarget as HTMLButtonElement).style.color = '#1C1B2A'; }}
        onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; (e.currentTarget as HTMLButtonElement).style.color = '#A7A3AD'; }}
      >
        <X size={20} strokeWidth={2.5}/>
      </button>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          aria-label={label ?? `Lesson progress ${Math.round(progress * 100)}%`}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={safeTotal}
          aria-valuenow={safeCompleted}
          style={{
            height: 10,
            borderRadius: 100,
            background: '#ECE8E1',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <motion.div
            initial={false}
            animate={{ width: `${progress * 100}%` }}
            transition={{ duration: 0.34, ease: 'easeOut' }}
            style={{
              position: 'absolute',
              inset: '0 auto 0 0',
              borderRadius: 100,
              background: 'linear-gradient(90deg,#2BD46B,#8FE34A)',
              boxShadow: '0 0 16px rgba(43,212,107,.22)',
            }}
          />
        </div>
        {label && (
          <div
            style={{
              marginTop: 4,
              fontFamily: 'var(--atl-font-body)',
              fontSize: 10,
              fontWeight: 750,
              color: '#A7A3AD',
              textAlign: 'center',
              lineHeight: 1,
            }}
          >
            {label}
          </div>
        )}
      </div>

      <div style={{
        display: 'flex', alignItems: 'center', gap: '4px',
        background: '#FAF2D0', border: '1.5px solid #F0E090',
        borderRadius: '100px', padding: '4px 10px', flexShrink: 0,
      }}>
        <Zap size={13} fill="#B9E534" color="#B9E534" strokeWidth={0}/>
        <span style={{ fontSize: '13px', fontWeight: 700, color: '#7A6A00', fontFamily: 'var(--atl-font-body)', lineHeight: 1 }}>{streak}</span>
      </div>
    </div>
  );
}
