import React, { useState, useRef, useEffect } from 'react';
import { ExtractionResponse, StudentRaw } from '../types';
import { ChevronRight, ChevronLeft, Edit3, Check, CameraOff, ChevronDown, ChevronUp, GripVertical, ShieldCheck, Eye, Scale } from 'lucide-react';
import { cleanSubjectName, findScoreForSubject } from '../utils/tabularScoreParser';

interface ScoreCrossCheckPanelProps {
  extractedData: ExtractionResponse;
  onCompleteCrossCheck: (updatedData: ExtractionResponse) => void;
  sheetImages?: string[];
  onViewImage?: (index: number) => void;
}

export const ScoreCrossCheckPanel: React.FC<ScoreCrossCheckPanelProps> = ({
  extractedData,
  onCompleteCrossCheck,
  sheetImages,
  onViewImage,
}) => {
  const [students, setStudents] = useState<any[]>(() => {
    const rawList = extractedData.students || [];
    return rawList.map((s: any, idx: number) => {
      const name = s.name || s.studentName || s.fullName || s.student_name || s.student || `Student ${idx + 1}`;
      const id = s.id || `stu_${idx + 1}`;
      let scoresMap: Record<string, { test: number; exam: number; lowConfidence?: boolean }> = {};

      if (s.scores && typeof s.scores === 'object') {
        Object.entries(s.scores).forEach(([subj, sc]: [string, any]) => {
          if (sc && typeof sc === 'object') {
            const cleanSubj = cleanSubjectName(subj);
            scoresMap[cleanSubj] = {
              test: Number(sc.test) || 0,
              exam: Number(sc.exam) || 0,
              lowConfidence: Boolean(sc.lowConfidence || sc.testLowConfidence || sc.examLowConfidence),
            };
          }
        });
      }

      if (Array.isArray(s.subjectScores)) {
        s.subjectScores.forEach((item: any) => {
          if (item && item.subject) {
            const cleanSubj = cleanSubjectName(item.subject);
            scoresMap[cleanSubj] = {
              test: Number(item.test) || 0,
              exam: Number(item.exam) || 0,
              lowConfidence: Boolean(item.lowConfidence || item.reviewRequired || item.testLowConfidence || item.examLowConfidence),
            };
          }
        });
      }

      return {
        ...s,
        id,
        name,
        scores: scoresMap,
      };
    });
  });

  // Dynamically collect only subjects present on uploaded grade sheet / stitched broadsheet
  const [subjects, setSubjects] = useState<string[]>(() => {
    const list: string[] = [];
    const seen = new Set<string>();

    const addSubj = (s: any) => {
      if (!s || typeof s !== 'string') return;
      const clean = cleanSubjectName(s.trim());
      if (!clean) return;
      const norm = clean.toLowerCase();
      if (!seen.has(norm)) {
        seen.add(norm);
        list.push(clean);
      }
    };

    if (Array.isArray(extractedData.subjects)) {
      extractedData.subjects.forEach(addSubj);
    }

    if (Array.isArray(extractedData.students)) {
      extractedData.students.forEach((stu: any) => {
        if (Array.isArray(stu.subjectScores)) {
          stu.subjectScores.forEach((sc: any) => {
            if (sc?.subject) addSubj(sc.subject);
          });
        }
        if (stu.scores && typeof stu.scores === 'object') {
          Object.keys(stu.scores).forEach(addSubj);
        }
      });
    }

    return list.length > 0 ? list : ['Mathematics', 'English Studies'];
  });

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  
  // Resizable Student Name Column Width - calibrated for 50/50 split (never longer than subject/scores)
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const [nameColWidth, setNameColWidth] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const screenW = window.innerWidth;
      if (screenW < 640) {
        return Math.max(140, Math.floor((screenW - 32) * 0.48));
      }
      return 200;
    }
    return 180;
  });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartXRef = useRef<number>(0);
  const startWidthRef = useRef<number>(180);

  // Auto-calibrate to half container space on mount and resize so name and score columns each take equal half
  useEffect(() => {
    const updateToHalf = () => {
      if (tableContainerRef.current) {
        const containerW = tableContainerRef.current.clientWidth;
        if (containerW > 0) {
          const half = Math.floor(containerW * 0.5);
          setNameColWidth(Math.max(130, Math.min(half, window.innerWidth < 640 ? half : 220)));
        }
      }
    };
    updateToHalf();
    window.addEventListener('resize', updateToHalf);
    return () => window.removeEventListener('resize', updateToHalf);
  }, []);

  const resetToHalf = () => {
    const containerW = tableContainerRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 400);
    const half = Math.floor(containerW * 0.5);
    setNameColWidth(Math.max(130, Math.min(half, window.innerWidth < 640 ? half : 220)));
  };

  // Sync state whenever new extraction arrives from server
  useEffect(() => {
    if (!extractedData) return;
    const rawList = extractedData.students || [];
    const mappedStudents = rawList.map((s: any, idx: number) => {
      const name = s.name || s.studentName || s.fullName || s.student_name || s.student || `Student ${idx + 1}`;
      const id = s.id || `stu_${idx + 1}`;
      let scoresMap: Record<string, { test: number; exam: number; lowConfidence?: boolean }> = {};

      if (s.scores && typeof s.scores === 'object') {
        Object.entries(s.scores).forEach(([subj, sc]: [string, any]) => {
          if (sc && typeof sc === 'object') {
            const cleanSubj = cleanSubjectName(subj);
            scoresMap[cleanSubj] = {
              test: Number(sc.test) || 0,
              exam: Number(sc.exam) || 0,
              lowConfidence: Boolean(sc.lowConfidence || sc.testLowConfidence || sc.examLowConfidence),
            };
          }
        });
      }

      if (Array.isArray(s.subjectScores)) {
        s.subjectScores.forEach((item: any) => {
          if (item && item.subject) {
            const cleanSubj = cleanSubjectName(item.subject);
            scoresMap[cleanSubj] = {
              test: Number(item.test) || 0,
              exam: Number(item.exam) || 0,
              lowConfidence: Boolean(item.lowConfidence || item.reviewRequired || item.testLowConfidence || item.examLowConfidence),
            };
          }
        });
      }

      return {
        ...s,
        id,
        name,
        scores: scoresMap,
      };
    });

    setStudents(mappedStudents);

    const list: string[] = [];
    const seen = new Set<string>();
    const addSubj = (sub: any) => {
      if (!sub || typeof sub !== 'string') return;
      const clean = cleanSubjectName(sub.trim());
      if (!clean) return;
      const norm = clean.toLowerCase();
      if (!seen.has(norm)) {
        seen.add(norm);
        list.push(clean);
      }
    };

    if (Array.isArray(extractedData.subjects)) {
      extractedData.subjects.forEach(addSubj);
    }
    rawList.forEach((stu: any) => {
      if (Array.isArray(stu.subjectScores)) {
        stu.subjectScores.forEach((sc: any) => {
          if (sc?.subject) addSubj(sc.subject);
        });
      }
      if (stu.scores && typeof stu.scores === 'object') {
        Object.keys(stu.scores).forEach(addSubj);
      }
    });

    setSubjects(list.length > 0 ? list : ['Mathematics', 'English Studies']);
    setCurrentIndex(0);
  }, [extractedData]);

  const batchSize = 3; // Exactly 3 students at a time as requested by user
  const currentBatch = students.slice(currentIndex, currentIndex + batchSize);
  const totalStudents = students.length;
  const totalBatches = Math.ceil(totalStudents / batchSize) || 1;
  const currentBatchNumber = Math.floor(currentIndex / batchSize) + 1;

  // Resilient subject score accessor with alias mapping
  const getScoreForSubject = (studentScores: Record<string, any> | undefined, subject: string): { test: number; exam: number; lowConfidence?: boolean } => {
    if (!studentScores) return { test: 0, exam: 0, lowConfidence: false };
    if (studentScores[subject]) return studentScores[subject];

    const matched = findScoreForSubject(studentScores, subject);
    if (matched && (matched.test > 0 || matched.exam > 0)) {
      return { test: matched.test, exam: matched.exam, lowConfidence: false };
    }

    const targetNorm = subject.toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const [key, val] of Object.entries(studentScores)) {
      const keyNorm = key.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (keyNorm === targetNorm) return val;

      // Special ICT <-> Computer <-> Data Processing bidirectional alias
      const isTargetIct = targetNorm === 'ict' || targetNorm.includes('computer') || targetNorm.includes('dataprocessing');
      const isKeyIct = keyNorm === 'ict' || keyNorm.includes('computer') || keyNorm.includes('dataprocessing');
      if (isTargetIct && isKeyIct) return val;
    }

    return { test: 0, exam: 0, lowConfidence: false };
  };

  // Handle dragging to unfold/fold student name column width
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      const deltaX = e.clientX - dragStartXRef.current;
      const containerW = tableContainerRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 400);
      // Student name can never exceed 50% of the space (never longer than subject/scores)
      const maxW = Math.max(140, Math.floor(containerW * 0.5));
      const minW = Math.min(120, Math.floor(containerW * 0.3));
      const newWidth = Math.max(minW, Math.min(maxW, startWidthRef.current + deltaX));
      setNameColWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  const startDragging = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    dragStartXRef.current = e.clientX;
    startWidthRef.current = nameColWidth;
  };

  // Handle student name change
  const handleNameChange = (studentId: string, newName: string) => {
    setStudents(prev =>
      prev.map(s => (s.id === studentId ? { ...s, name: newName } : s))
    );
  };

  // Handle subject name edit
  const handleSubjectRename = (oldSubj: string, newSubj: string) => {
    const trimmed = newSubj.trim();
    if (!trimmed || subjects.includes(trimmed)) return;

    setSubjects(prev => prev.map(sub => (sub === oldSubj ? trimmed : sub)));

    setStudents(prev =>
      prev.map(s => {
        const scores = s.scores || {};
        if (scores[oldSubj] !== undefined) {
          const val = scores[oldSubj];
          delete scores[oldSubj];
          scores[trimmed] = val;
        }
        return { ...s, scores };
      })
    );
  };

  // Handle score change for test or exam
  const handleScoreChange = (studentId: string, subject: string, field: 'test' | 'exam', value: string) => {
    const val = value === '' ? 0 : parseFloat(value) || 0;

    setStudents(prev =>
      prev.map(s => {
        if (s.id !== studentId) return s;
        const currentScores = s.scores || {};
        const currentSubj = getScoreForSubject(currentScores, subject);
        return {
          ...s,
          scores: {
            ...currentScores,
            [subject]: {
              ...currentSubj,
              [field]: val,
              lowConfidence: false,
            },
          },
        };
      })
    );
  };

  const handleNextBatch = () => {
    if (currentIndex + batchSize < totalStudents) {
      setCurrentIndex(prev => prev + batchSize);
    } else {
      // Build final verified students across all stitched subjects
      const finalizedStudents = students.map((s, sIdx) => {
        const studentScores = s.scores || {};
        const subjectScoresList: any[] = [];
        const scoreRecord: Record<string, { test: number; exam: number }> = {};

        subjects.forEach(subj => {
          const sc = getScoreForSubject(studentScores, subj);
          const t = Number(sc.test) || 0;
          const e = Number(sc.exam) || 0;
          scoreRecord[subj] = { test: t, exam: e };
          subjectScoresList.push({
            subject: subj,
            test: t,
            exam: e,
            lowConfidence: Boolean(sc.lowConfidence),
          });
        });

        return {
          ...s,
          id: s.id || `stu_${sIdx + 1}`,
          name: s.name,
          scores: scoreRecord,
          subjectScores: subjectScoresList,
        };
      });

      onCompleteCrossCheck({
        ...extractedData,
        subjects,
        students: finalizedStudents,
      });
    }
  };

  const handlePrevBatch = () => {
    if (currentIndex - batchSize >= 0) {
      setCurrentIndex(prev => prev - batchSize);
    }
  };

  return (
    <div className="bg-[#111827] border border-white/[0.08] rounded-2xl p-5 sm:p-6 shadow-xl space-y-5 text-slate-100 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold text-white font-display">
                Careful 3-by-3 Verification Step
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 tabular-nums">
                Group {currentBatchNumber} of {totalBatches}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Verifying students in groups of 3 (Students #{currentIndex + 1} to #{Math.min(currentIndex + batchSize, totalStudents)}). Click <strong className="text-slate-200">Done &amp; Next 3 Students</strong> to proceed.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
          {sheetImages && sheetImages.length > 0 && onViewImage && (
            <button
              type="button"
              onClick={() => onViewImage(0)}
              className="btn-secondary-outline text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
              title="Click to view full uploaded sheet image"
            >
              <Eye className="w-3.5 h-3.5 text-blue-400" />
              <span>View Sheet Photo ({sheetImages.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={resetToHalf}
            className="btn-secondary-outline text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
            title="Set Student Name and Subject / Scores to take equal half space each"
          >
            <Scale className="w-3.5 h-3.5 text-blue-400" />
            <span>50/50 Half Space</span>
          </button>

          <span className="text-xs font-medium text-slate-300 bg-[#0B0F19] border border-white/[0.08] px-2.5 py-1 rounded-full tabular-nums">
            #{currentIndex + 1}–#{Math.min(currentIndex + batchSize, totalStudents)} of {totalStudents}
          </span>

          {/* Collapse Button */}
          <button
            type="button"
            onClick={() => setIsCollapsed(prev => !prev)}
            className="p-2 rounded-xl border border-slate-700 bg-transparent hover:bg-slate-800/70 text-slate-300 hover:text-white flex items-center justify-center transition-all cursor-pointer"
            title={isCollapsed ? "Expand Cross-Check Panel" : "Collapse Cross-Check Panel"}
          >
            {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <>
          {/* Sheet Matrix Style Table with Responsive Sticky Student Names (Equal 50/50 Half Space) */}
          <div ref={tableContainerRef} className="overflow-x-auto border border-white/[0.08] rounded-xl bg-[#0B0F19] relative">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0F172A] border-b border-white/[0.08] text-xs font-semibold text-slate-200 tracking-wide">
                  {/* Sticky Student Name Column Header - Takes 50% half space */}
                  <th
                    className="py-3 px-2 sm:px-3 sticky left-0 z-30 bg-[#0F172A] border-r border-white/[0.08] shadow-[4px_0_12px_rgba(0,0,0,0.45)] select-none"
                    style={{
                      width: `${nameColWidth}px`,
                      minWidth: `${nameColWidth}px`,
                      maxWidth: `${nameColWidth}px`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs">Student Name</span>
                      
                      {/* Draggable V Handle */}
                      <div
                        onMouseDown={startDragging}
                        className="w-5 h-6 bg-blue-500/15 hover:bg-blue-500/30 border border-blue-500/40 rounded flex items-center justify-center cursor-ew-resize transition-colors shrink-0"
                        title="Drag horizontally to adjust (maximum 50% width)"
                      >
                        <GripVertical className="w-3 h-3 text-blue-400" />
                      </div>
                    </div>
                  </th>

                  {/* Scrollable Subject Columns - Takes at least half space each */}
                  {subjects.map((subj, idx) => {
                    return (
                      <th
                        key={`${subj}-${idx}`}
                        className="py-3 px-2 sm:px-3 text-center border-r border-white/[0.08]"
                        style={{
                          width: `${Math.max(150, nameColWidth)}px`,
                          minWidth: `${Math.max(140, nameColWidth)}px`,
                        }}
                      >
                        <div className="flex items-center justify-center gap-1 mb-1">
                          <input
                            type="text"
                            value={subj}
                            onChange={(e) => handleSubjectRename(subj, e.target.value)}
                            className="w-28 sm:w-36 text-center px-2 py-1 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-xs font-semibold text-blue-300 focus:outline-none"
                            title="Click to edit subject name"
                          />
                        </div>
                        <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-400">
                          <span>Test (40)</span>
                          <span>•</span>
                          <span>Exam (60)</span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs">
                {currentBatch.map((stu, bIdx) => {
                  const globalIdx = currentIndex + bIdx + 1;
                  const studentScores = stu.scores || {};
                  return (
                    <tr key={stu.id || globalIdx} className="hover:bg-slate-900/45 transition-colors">
                      {/* Sticky Student Name Column Body - 50% half space */}
                      <td
                        className="py-3 px-2 sm:px-3 sticky left-0 z-30 bg-[#0B0F19] border-r border-white/[0.08] shadow-[4px_0_12px_rgba(0,0,0,0.45)]"
                        style={{
                          width: `${nameColWidth}px`,
                          minWidth: `${nameColWidth}px`,
                          maxWidth: `${nameColWidth}px`,
                        }}
                      >
                        <div className="flex items-center space-x-1.5 sm:space-x-2">
                          <span className="w-6 h-6 rounded-lg bg-blue-500/15 text-blue-300 border border-blue-500/30 flex items-center justify-center text-[11px] font-semibold tabular-nums shrink-0">
                            #{globalIdx}
                          </span>
                          <input
                            type="text"
                            value={stu.name || ''}
                            onChange={(e) => handleNameChange(stu.id, e.target.value)}
                            className="w-full h-10 px-2.5 py-1.5 bg-[#111827] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-xs sm:text-sm font-medium text-white focus:outline-none truncate"
                            placeholder="Student Name"
                          />
                        </div>
                      </td>

                      {/* Scrollable Subject Scores Columns - 50% half space */}
                      {subjects.map((subj, idx) => {
                        const score = getScoreForSubject(studentScores, subj);
                        const hasBlurryOcr = Boolean(score.lowConfidence);
                        return (
                          <td
                            key={`${subj}-${idx}`}
                            className={`py-3 px-2 sm:px-3 text-center border-r border-white/[0.06] ${hasBlurryOcr ? 'bg-rose-950/20' : ''}`}
                            style={{
                              width: `${Math.max(150, nameColWidth)}px`,
                              minWidth: `${Math.max(140, nameColWidth)}px`,
                            }}
                          >
                            <div className="flex items-center justify-center gap-1.5 pb-2">
                              <div className="relative">
                                <input
                                  type="number"
                                  value={score.test === 0 ? '' : score.test}
                                  onChange={(e) => handleScoreChange(stu.id, subj, 'test', e.target.value)}
                                  className={`w-14 sm:w-16 h-10 text-center px-1.5 py-1.5 bg-[#111827] border rounded-lg text-xs font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/25 ${
                                    hasBlurryOcr ? 'border-rose-500 text-rose-200' : 'border-slate-700 text-white focus:border-blue-500'
                                  }`}
                                  title="Test Score (Max 40)"
                                  placeholder="0"
                                />
                                <span className="absolute -bottom-3.5 left-0 right-0 text-[9px] text-slate-400">Test</span>
                              </div>

                              <span className="text-slate-500 font-semibold px-0.5 text-xs">+</span>

                              <div className="relative">
                                <input
                                  type="number"
                                  value={score.exam === 0 ? '' : score.exam}
                                  onChange={(e) => handleScoreChange(stu.id, subj, 'exam', e.target.value)}
                                  className={`w-14 sm:w-16 h-10 text-center px-1.5 py-1.5 bg-[#111827] border rounded-lg text-xs font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/25 ${
                                    hasBlurryOcr ? 'border-rose-500 text-rose-200' : 'border-slate-700 text-white focus:border-blue-500'
                                  }`}
                                  title="Exam Score (Max 60)"
                                  placeholder="0"
                                />
                                <span className="absolute -bottom-3.5 left-0 right-0 text-[9px] text-slate-400">Exam</span>
                              </div>

                              {/* Broken Lens Indicator / Warning Badge */}
                              {hasBlurryOcr && (
                                <span
                                  className="text-rose-400 hover:text-rose-300 cursor-help shrink-0 ml-0.5"
                                  title="Handwriting or image was unclear in this cell. Please verify or edit the score."
                                >
                                  <CameraOff className="w-3.5 h-3.5 text-rose-400" />
                                </span>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Navigation Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={handlePrevBatch}
              disabled={currentIndex === 0}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors ${
                currentIndex === 0
                  ? 'border border-slate-800 text-slate-600 cursor-not-allowed'
                  : 'btn-secondary-outline cursor-pointer'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous Group</span>
            </button>

            <div className="text-xs text-slate-400 hidden sm:block tabular-nums">
              Group {currentBatchNumber} of {totalBatches}
            </div>

            <button
              type="button"
              onClick={handleNextBatch}
              className="btn-primary-blue min-h-[44px] px-6 py-2.5 rounded-xl font-semibold text-xs sm:text-sm text-white flex items-center gap-2 cursor-pointer transition-all"
            >
              <span>
                {currentIndex + batchSize < totalStudents ? 'Done & Next 3 Students' : 'Finish Cross-Check & Save'}
              </span>
              {currentIndex + batchSize < totalStudents ? (
                <ChevronRight className="w-4 h-4 text-white" />
              ) : (
                <Check className="w-4 h-4 text-white" />
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
