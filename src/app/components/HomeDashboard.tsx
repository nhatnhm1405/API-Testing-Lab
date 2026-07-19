import { motion } from "motion/react";
import { ArrowRight, BookOpen, FlaskConical, Gamepad2, Trophy, Zap } from "lucide-react";
import { MODULES } from "../data/courseData";
import { useIsMobile } from "./ui/use-mobile";

type View = 'home' | 'path' | 'lesson' | 'result' | 'skill-check' | 'diagrams' | 'simulator' | 'review';

interface HomeDashboardProps {
  onNavigate: (v: View) => void;
  completedLessons: Set<string>;
  xp: number;
  streak: number;
}

export function HomeDashboard({ onNavigate, completedLessons, xp, streak }: HomeDashboardProps) {
  const isMobile = useIsMobile();
  const visibleModules = MODULES.filter(module => !module.hidden);
  const totalLessons = visibleModules.reduce((sum, module) => sum + module.lessons.length, 0);
  const totalXP = visibleModules.reduce((sum, module) => sum + module.lessons.reduce((s, lesson) => s + lesson.xp, 0), 0);
  const completedCount = visibleModules.reduce(
    (sum, module) => sum + module.lessons.filter(lesson => completedLessons.has(lesson.id)).length,
    0
  );
  const completion = totalLessons === 0 ? 0 : Math.round((completedCount / totalLessons) * 100);

  return (
    <div
      style={{
        minHeight: '100%',
        background:
          'radial-gradient(900px 480px at 12% 10%, rgba(249,115,22,.08), transparent 58%), radial-gradient(880px 500px at 92% 4%, rgba(46,91,255,.07), transparent 58%), var(--atl-canvas)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isMobile ? '24px 16px 42px' : '48px 24px 68px',
      }}
    >
      <motion.section
        data-tour="start"
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.34, ease: 'easeOut' }}
        style={{
          width: '100%',
          maxWidth: 720,
          borderRadius: isMobile ? 24 : 30,
          border: '1.5px solid #F8C99B',
          background: 'linear-gradient(140deg,#FFF3E4 0%,#FFE7CE 50%,#FFEFDB 100%)',
          boxShadow: '0 2px 8px rgba(28,27,42,.06), 0 26px 70px rgba(124,45,18,.16)',
          padding: isMobile ? '24px 20px 22px' : '34px 36px 32px',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            width: 220,
            height: 220,
            borderRadius: '50%',
            right: -74,
            top: -86,
            background: 'rgba(249,115,22,.12)',
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            width: 170,
            height: 170,
            borderRadius: '50%',
            left: -78,
            bottom: -82,
            background: 'rgba(46,91,255,.08)',
          }}
        />

        <div style={{ position: 'relative', zIndex: 1, textAlign: 'center' }}>
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: 18,
              margin: '0 auto 16px',
              background: 'linear-gradient(135deg,#2E5BFF,#8B5CF6)',
              boxShadow: '0 10px 24px rgba(94,60,255,.32), inset 0 1px 0 rgba(255,255,255,.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FlaskConical size={30} color="#fff" strokeWidth={2.4} />
          </div>

          <span
            style={{
              fontFamily: 'var(--atl-font-body)',
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: '.13em',
              textTransform: 'uppercase',
              color: '#F97316',
            }}
          >
            API Testing Lab
          </span>

          <h1
            style={{
              fontFamily: 'var(--atl-font-display)',
              fontSize: isMobile ? '34px' : '48px',
              fontWeight: 800,
              lineHeight: 1.03,
              color: '#7C2D12',
              letterSpacing: '-0.035em',
              margin: '8px 0 8px',
            }}
          >
            The API Testing Course
          </h1>

          <p
            style={{
              fontFamily: 'var(--atl-font-body)',
              fontSize: isMobile ? '14px' : '16px',
              fontWeight: 600,
              color: '#B47C50',
              lineHeight: 1.5,
              maxWidth: 480,
              margin: '0 auto',
            }}
          >
            Start with a quick API game, then move through every lesson node from concepts to real-world testing.
          </p>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              margin: isMobile ? '18px 0 14px' : '20px 0 16px',
            }}
          >
            <motion.img
              src="/pho-bowl.png"
              alt="Bowl of pho"
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
              style={{
                width: isMobile ? 150 : 178,
                height: isMobile ? 150 : 178,
                objectFit: 'contain',
                filter: 'drop-shadow(0 14px 24px rgba(124,45,18,.25))',
              }}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, 1fr)',
              gap: 10,
              margin: isMobile ? '0 0 20px' : '0 0 24px',
            }}
          >
            <CourseStat icon={<Gamepad2 size={17} />} label="Game first" value="1 node" />
            <CourseStat icon={<BookOpen size={17} />} label="Lessons" value={`${totalLessons}`} />
            <CourseStat icon={<Trophy size={17} />} label="Progress" value={`${completion}%`} />
            <CourseStat icon={<Zap size={17} />} label="XP" value={`${xp}/${totalXP}`} />
          </div>

          <motion.button
            whileHover={{ y: -2, filter: 'brightness(1.03)' }}
            whileTap={{ y: 2, scale: 0.99 }}
            onClick={() => onNavigate('path')}
            style={{
              width: '100%',
              maxWidth: 520,
              height: 58,
              borderRadius: 17,
              border: 'none',
              cursor: 'pointer',
              background: 'linear-gradient(135deg,#F97316,#FB923C)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,.25), 0 5px 0 rgba(124,45,18,.26), 0 14px 28px rgba(249,115,22,.32)',
              color: '#fff',
              fontFamily: 'var(--atl-font-body)',
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: '.01em',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
            }}
          >
            Start <ArrowRight size={20} />
          </motion.button>

          <p
            style={{
              margin: '16px 0 0',
              fontFamily: 'var(--atl-font-body)',
              fontSize: 12,
              fontWeight: 700,
              color: '#9A6A45',
            }}
          >
            Current streak: {streak} day{streak === 1 ? '' : 's'}
          </p>
        </div>
      </motion.section>
    </div>
  );
}

function CourseStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div
      style={{
        minHeight: 62,
        borderRadius: 15,
        border: '1.5px solid #F8C99B',
        background: 'rgba(255,255,255,.58)',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 12px',
        textAlign: 'left',
      }}
    >
      <div
        aria-hidden="true"
        style={{
          width: 34,
          height: 34,
          borderRadius: 11,
          background: '#FFF7ED',
          color: '#F97316',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontFamily: 'var(--atl-font-body)',
            fontSize: 11,
            fontWeight: 800,
            color: '#B47C50',
            textTransform: 'uppercase',
            letterSpacing: '.06em',
            whiteSpace: 'nowrap',
          }}
        >
          {label}
        </div>
        <div
          style={{
            fontFamily: 'var(--atl-font-display)',
            fontSize: 16,
            fontWeight: 800,
            color: '#7C2D12',
            lineHeight: 1.1,
            marginTop: 2,
          }}
        >
          {value}
        </div>
      </div>
    </div>
  );
}
