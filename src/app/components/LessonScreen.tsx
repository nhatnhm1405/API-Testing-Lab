import { useCallback, useEffect, useState, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { TactileButton } from "./TactileButton";
import { ProgressBar } from "./ProgressBar";
import { FocusFrame } from "./FocusFrame";
import { Mascot } from "./Mascot";
import { WhyModal } from "./WhyModal";
import { FillBlankExercise } from "./FillBlank";
import { DragDropCategorizeExercise } from "./DragDropCategorize";
import { DragDropOrderExercise } from "./DragDropOrder";
import { MiniPostman } from "./MiniPostman";
import { InteractiveExperience, TestResultPill } from "./InteractiveExperience";
import { RequestBuilderLesson } from "./request-builder/RequestBuilderLesson";
import { Emoji } from "../lib/emoji";
import { MODULES, getCorrectAnswer, getHint } from "../data/courseData";
import { playSound } from "../lib/sound";
import type { FillBlankData, DragCategorizeData, DragOrderData, PostmanData, InteractiveData, RequestBuilderData, LessonData } from "../data/courseData";
import type { LessonNodeProgress, NodeCompletionResult } from "../types/lessonSession";

type View = 'home' | 'path' | 'lesson' | 'result' | 'skill-check' | 'diagrams' | 'simulator' | 'review';
type Phase = 'answering' | 'correct' | 'wrong';

interface LessonScreenProps {
  onNavigate: (v: View) => void;
  onLessonComplete: (result: NodeCompletionResult) => void;
  onMistake: (lessonId: string) => void;
  target: { moduleIdx: number; lessonIdx: number };
  streak: number;
  launchReveal?: boolean;
}

type LessonSession = {
  nodeId: string;
  moduleId: string;
  exercises: LessonData[];
  currentExerciseIndex: number;
};

const getInitialNodeProgress = (data: LessonData): LessonNodeProgress =>
  data.type === 'interactive'
    ? { completedStepCount: 0, totalStepCount: 3, label: 'Step 1 of 3' }
    : data.type === 'request-builder'
    ? { completedStepCount: 0, totalStepCount: data.steps.length, label: `Step 1 of ${data.steps.length}` }
    : { completedStepCount: 0, totalStepCount: 1, label: 'Question 1 of 1' };

export function LessonScreen({ onNavigate, onLessonComplete, onMistake, target, streak, launchReveal = false }: LessonScreenProps) {
  const mod     = MODULES[target.moduleIdx];
  const safeIdx = Math.min(Math.max(target.lessonIdx, 0), mod.lessons.length - 1);
  const lesson  = mod.lessons[safeIdx];
  const session: LessonSession = {
    nodeId: lesson.id,
    moduleId: mod.id,
    exercises: [lesson.data],
    currentExerciseIndex: 0,
  };
  const currentExercise = session.exercises[session.currentExerciseIndex];

  const [phase,         setPhase]         = useState<Phase>('answering');
  const [isReady,       setIsReady]       = useState(false);
  const [checkTrigger,  setCheckTrigger]  = useState(0);
  const [showWhy,       setShowWhy]       = useState(false);
  const [nodeProgress,  setNodeProgress]  = useState<LessonNodeProgress>(() => getInitialNodeProgress(lesson.data));
  // How many times the learner has missed THIS lesson, and a remount counter so
  // "Try again" gives a clean exercise. `revealed` shows the answer + explanation
  // once the learner has earned the way out (or asked for it after 2 misses).
  const [wrongCount,    setWrongCount]    = useState(0);
  const [attempt,       setAttempt]       = useState(0);
  const [revealed,      setRevealed]      = useState(false);
  const hasCommittedCompletionRef = useRef(false);

  useEffect(() => {
    setPhase('answering');
    setIsReady(false);
    setCheckTrigger(0);
    setShowWhy(false);
    setNodeProgress(getInitialNodeProgress(lesson.data));
    setWrongCount(0);
    setAttempt(0);
    setRevealed(false);
    hasCommittedCompletionRef.current = false;
  }, [lesson.id]);

  // Offer the "Reveal answer" escape hatch from the 2nd wrong try onward.
  const canReveal = wrongCount >= 2;

  const isCorrect = phase === 'correct';
  const isWrong   = phase === 'wrong';
  const type      = currentExercise.type;
  const isPostman = type === 'postman';
  const isInteractive = type === 'interactive';
  const isRequestBuilder = type === 'request-builder';
  const ownsLessonChrome = isPostman || isInteractive || isRequestBuilder;

  const markNodeProgressComplete = () => {
    setNodeProgress(current => ({
      completedStepCount: current.totalStepCount,
      totalStepCount: current.totalStepCount,
      label: current.totalStepCount === 1 ? 'Question 1 of 1' : `Step ${current.totalStepCount} of ${current.totalStepCount}`,
    }));
  };

  const commitNodeCompletion = useCallback((correct: boolean) => {
    if (hasCommittedCompletionRef.current) return;
    hasCommittedCompletionRef.current = true;
    markNodeProgressComplete();

    const correctAnswers = correct ? 1 : 0;
    const totalQuestions = 1;
    onLessonComplete({
      nodeId: session.nodeId,
      moduleId: session.moduleId,
      score: Math.round((correctAnswers / totalQuestions) * 100),
      correctAnswers,
      totalQuestions,
      xpEarned: correct ? lesson.xp : 0,
      completedAt: Date.now(),
    });
  }, [lesson.xp, onLessonComplete, session.moduleId, session.nodeId]);

  const handleExerciseResult = (correct: boolean) => {
    if (!correct) {
      onMistake(lesson.id);
      setWrongCount(c => c + 1);
    }
    playSound(correct ? 'correct' : 'wrong');
    if (correct) markNodeProgressComplete();
    setPhase(correct ? 'correct' : 'wrong');
  };

  const handleCheck = () => {
    if (isPostman) return;
    setCheckTrigger(t => t + 1);
  };

  // Wrong answers don't advance — they hand the learner a fresh attempt.
  // Bumping `attempt` remounts the exercise so its highlights/word-bank reset.
  const handleTryAgain = () => {
    setPhase('answering');
    setIsReady(false);
    setCheckTrigger(0);
    setAttempt(a => a + 1);
  };

  const handleContinue = () => {
    if (showWhy) { setShowWhy(false); }
    commitNodeCompletion(isCorrect);
  };

  const frameState = isCorrect ? 'correct' : isWrong ? 'wrong' : 'default';

  const checkReady = isPostman ? false : isReady;

  const explanation   = (currentExercise as { explanation: string }).explanation ?? '';
  const correctAnswer = getCorrectAnswer(currentExercise);
  const hint          = getHint(currentExercise);

  return (
    <>
      <div style={{ minHeight:'100%', background:'var(--atl-canvas)', display:'flex', flexDirection:'column' }}>
        {/* Progress bar */}
        <motion.div
          initial={launchReveal ? { opacity: 0, y: -10, scaleX: 0.96 } : false}
          animate={{ opacity: 1, y: 0, scaleX: 1 }}
          transition={{ duration: launchReveal ? 0.28 : 0, delay: launchReveal ? 0.04 : 0, ease: 'easeOut' }}
          style={{ background:'#FFF', borderBottom:'1.5px solid #F2EFEA', padding:'10px 20px', position:'sticky', top:0, zIndex:20, transformOrigin:'50% 0%' }}
        >
          <ProgressBar
            total={nodeProgress.totalStepCount}
            completed={nodeProgress.completedStepCount}
            label={nodeProgress.label}
            streak={streak}
            onClose={() => onNavigate('path')}
          />
        </motion.div>

        {/* Exercise area */}
        <div style={{ flex:1, maxWidth: isRequestBuilder ? 1120 : isPostman ? 900 : 640, margin:'0 auto', width:'100%', padding: isRequestBuilder ? '24px 20px 80px' : isPostman ? '24px 20px 60px' : '24px 20px 160px', boxSizing:'border-box' }}>
          <AnimatePresence mode="wait">
            <motion.div
              key={`${lesson.id}-${attempt}`}
              initial={launchReveal ? { opacity:0, y:18, scale:0.985 } : { opacity:0, x:20 }}
              animate={{ opacity:1, x:0, y:0, scale:1 }}
              exit={{ opacity:0, x:-20 }}
              transition={{ duration: launchReveal ? .38 : .25, delay: launchReveal ? .28 : 0, ease:'easeOut' }}
            >

              {/* Module + lesson label */}
              <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:20 }}>
                <span style={{ fontFamily:'var(--atl-font-body)',fontSize:'12px',fontWeight:700,color:mod.accent,background:`${mod.accent}18`,borderRadius:'100px',padding:'3px 12px' }}>
                  {mod.title}
                </span>
                <span style={{ fontFamily:'var(--atl-font-body)',fontSize:'12px',fontWeight:600,color:'#A7A3AD' }}>
                  {lesson.title}
                </span>
              </div>

              {/* Postman & Interactive own their full chrome — no FocusFrame */}
              {isPostman ? (
                <MiniPostman
                  data={currentExercise as PostmanData}
                  onResult={handleExerciseResult}
                  phase={phase}
                />
              ) : isInteractive ? (
                <InteractiveExperience
                  data={currentExercise as InteractiveData}
                  xp={lesson.xp}
                  accent={mod.accent}
                  onMistake={() => onMistake(lesson.id)}
                  onProgressChange={setNodeProgress}
                  onComplete={commitNodeCompletion}
                />
              ) : isRequestBuilder ? (
                <RequestBuilderLesson
                  data={currentExercise as RequestBuilderData}
                  nodeId={session.nodeId}
                  moduleId={session.moduleId}
                  xp={lesson.xp}
                  accent={mod.accent}
                  onProgressChange={setNodeProgress}
                  onComplete={onLessonComplete}
                />
              ) : (
                <FocusFrame state={frameState}>
                  <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16 }}>
                    <span style={{ fontFamily:'var(--atl-font-body)',fontSize:'11px',fontWeight:700,letterSpacing:'.08em',textTransform:'uppercase',color:'#A7A3AD' }}>
                      Question {session.currentExerciseIndex + 1} / {session.exercises.length}
                    </span>
                    <span style={{ fontFamily:'var(--atl-font-body)',fontSize:'11px',fontWeight:700,color:'#A7A3AD' }}>
                      {lesson.xp} XP
                    </span>
                  </div>

                  {type === 'fill-blank' && (
                    <FillBlankExercise
                      template={(currentExercise as FillBlankData).template}
                      blanks={(currentExercise as FillBlankData).blanks}
                      wordBank={(currentExercise as FillBlankData).wordBank}
                      instruction={(currentExercise as FillBlankData).instruction}
                      checkTrigger={checkTrigger}
                      onReadyChange={setIsReady}
                      onResult={handleExerciseResult}
                      phase={phase}
                    />
                  )}

                  {type === 'drag-categorize' && (
                    <DragDropCategorizeExercise
                      instruction={(currentExercise as DragCategorizeData).instruction}
                      buckets={(currentExercise as DragCategorizeData).buckets}
                      cards={(currentExercise as DragCategorizeData).cards}
                      checkTrigger={checkTrigger}
                      onReadyChange={setIsReady}
                      onResult={handleExerciseResult}
                      phase={phase}
                    />
                  )}

                  {type === 'drag-order' && (
                    <DragDropOrderExercise
                      instruction={(currentExercise as DragOrderData).instruction}
                      items={(currentExercise as DragOrderData).items}
                      checkTrigger={checkTrigger}
                      onReadyChange={setIsReady}
                      onResult={handleExerciseResult}
                      phase={phase}
                    />
                  )}

                </FocusFrame>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom CTA (postman & interactive render their own) */}
        {!ownsLessonChrome && (
          <AnimatePresence>
            {phase !== 'answering' ? (
              <motion.div key="feedback"
                initial={{ y:80,opacity:0 }} animate={{ y:0,opacity:1 }} exit={{ y:60,opacity:0 }}
                transition={{ type:'spring',stiffness:400,damping:32 }}
                style={{ position:'fixed',bottom:0,left:0,right:0,background:isCorrect?'#ECFDF3':'#FFF1F2',borderTop:`2px solid ${isCorrect?'#BBF7D0':'#FECDD3'}`,padding:'16px 20px 28px',zIndex:30 }}>
                <div style={{ maxWidth:640,margin:'0 auto',display:'flex',alignItems:'center',gap:16 }}>
                  <Mascot state={isCorrect?'correct':'wrong'} size="md" showBubble bubbleText={isCorrect?'Correct! 🎉':revealed?'Here\'s the answer':'Not quite!'}/>
                  <div style={{ flex:1,minWidth:0 }}>
                    <TestResultPill pass={isCorrect} />
                    <p style={{ fontFamily:'var(--atl-font-display)',fontSize:'17px',fontWeight:800,color:isCorrect?'#15803D':'#BE123C',margin:'0 0 3px' }}>
                      {isCorrect ? 'Correct!' : revealed ? 'The answer' : 'Not quite!'}
                    </p>

                    {isCorrect ? (
                      <>
                        <p style={{ fontFamily:'var(--atl-font-body)',fontSize:'13px',color:'#166534',margin:0,fontWeight:500,lineHeight:1.4 }}>
                          {`+${lesson.xp} XP earned!`}
                        </p>
                        <button onClick={() => setShowWhy(true)}
                          style={{ marginTop:5,background:'none',border:'none',cursor:'pointer',fontFamily:'var(--atl-font-body)',fontSize:'13px',fontWeight:700,color:'#16A34A',textDecoration:'underline',padding:0 }}>
                          Why? →
                        </button>
                      </>
                    ) : revealed ? (
                      <>
                        {correctAnswer && (
                          <p style={{ fontFamily:'var(--atl-font-body)',fontSize:'13px',color:'#9F1239',margin:'0 0 3px',fontWeight:700,lineHeight:1.4 }}>
                            ✓ {correctAnswer}
                          </p>
                        )}
                        <p style={{ fontFamily:'var(--atl-font-body)',fontSize:'13px',color:'#9F1239',margin:0,fontWeight:500,lineHeight:1.4 }}>
                          {explanation}
                        </p>
                      </>
                    ) : (
                      <p style={{ fontFamily:'var(--atl-font-body)',fontSize:'13px',color:'#9F1239',margin:0,fontWeight:500,lineHeight:1.4 }}>
                        <Emoji e="💡" /> {hint}
                      </p>
                    )}
                  </div>

                  {/* Correct or revealed → may continue. Otherwise stay and retry. */}
                  {isCorrect || revealed ? (
                    <TactileButton variant="continue" onClick={handleContinue} size="md">Continue</TactileButton>
                  ) : (
                    <div style={{ display:'flex',flexDirection:'column',gap:8,flexShrink:0 }}>
                      <TactileButton variant="check" onClick={handleTryAgain} size="md">Try again</TactileButton>
                      {canReveal && (
                        <button onClick={() => { playSound('reveal'); setRevealed(true); markNodeProgressComplete(); }}
                          style={{ background:'none',border:'none',cursor:'pointer',fontFamily:'var(--atl-font-body)',fontSize:'12px',fontWeight:700,color:'#E11D48',textDecoration:'underline',padding:0,whiteSpace:'nowrap' }}>
                          Reveal answer
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div key="check"
                initial={{ y:20,opacity:0 }} animate={{ y:0,opacity:1 }} exit={{ y:20,opacity:0 }}
                transition={{ duration:.2 }}
                style={{ position:'fixed',bottom:0,left:0,right:0,background:'linear-gradient(to top,var(--atl-canvas) 70%,transparent)',padding:'20px 20px 28px',zIndex:30 }}>
                <div style={{ maxWidth:640,margin:'0 auto' }}>
                  <TactileButton variant={checkReady ? 'check' : 'disabled'} disabled={!checkReady} fullWidth onClick={handleCheck}>
                    Check
                  </TactileButton>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}

        {phase === 'answering' && !isRequestBuilder && (
          <div
            data-lesson-mascot-anchor
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: 'clamp(18px, 3vw, 32px)',
              bottom: 'clamp(92px, 12vh, 118px)',
              width: 56,
              height: 56,
              zIndex: 31,
              pointerEvents: 'none',
            }}
          >
            <motion.div
              initial={launchReveal ? { opacity: 0, y: -22, scale: 0.86 } : { opacity: 1, y: 0, scale: 1 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: launchReveal ? 0.28 : 0, delay: launchReveal ? 1.22 : 0, ease: 'easeOut' }}
              style={{ filter: 'drop-shadow(0 9px 16px rgba(217,119,87,.2))' }}
            >
              <Mascot state="idle" size="sm" animated />
            </motion.div>
          </div>
        )}

        {/* Postman: continue button after success */}
        {isPostman && phase === 'correct' && (
          <motion.div initial={{ y:60,opacity:0 }} animate={{ y:0,opacity:1 }} transition={{ type:'spring',stiffness:400,damping:32 }}
            style={{ position:'fixed',bottom:0,left:0,right:0,background:'#ECFDF3',borderTop:'2px solid #BBF7D0',padding:'16px 20px 28px',zIndex:30 }}>
            <div style={{ maxWidth:900,margin:'0 auto',display:'flex',alignItems:'center',gap:16 }}>
              <Mascot state="correct" size="md" showBubble bubbleText="Request succeeded! 🎉"/>
              <div style={{ flex:1 }}>
                <TestResultPill pass={true} />
                <p style={{ fontFamily:'var(--atl-font-display)',fontSize:'17px',fontWeight:800,color:'#15803D',margin:'0 0 2px' }}>Well done!</p>
                <p style={{ fontFamily:'var(--atl-font-body)',fontSize:'13px',color:'#166534',margin:0,fontWeight:500 }}>{`+${lesson.xp} XP earned!`}</p>
              </div>
              <TactileButton variant="continue" onClick={handleContinue} size="md">Continue</TactileButton>
            </div>
          </motion.div>
        )}
      </div>

      <WhyModal isOpen={showWhy} explanation={explanation} onClose={() => setShowWhy(false)} onContinue={handleContinue}/>
    </>
  );
}
