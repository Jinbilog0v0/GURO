import React, { useState, useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface LeaveClassroomModalProps {
    isOpen: boolean;
    classroomCode: string;
    onClose: () => void;
    onConfirm: () => void;
}

function generateVerificationCode(): string {
    const words = ['LEAVE', 'EXIT', 'CONFIRM', 'CHANGE'];
    const word = words[Math.floor(Math.random() * words.length)];
    const digits = Math.floor(1000 + Math.random() * 9000);
    return `${word}-${digits}`;
}

export const LeaveClassroomModal: React.FC<LeaveClassroomModalProps> = ({
    isOpen,
    classroomCode,
    onClose,
    onConfirm,
}) => {
    const [challenge, setChallenge] = useState('');
    const [typed, setTyped] = useState('');

    useEffect(() => {
        if (isOpen) {
            setChallenge(generateVerificationCode());
            setTyped('');
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const isMatched = typed.trim().toUpperCase() === challenge;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!isMatched) return;
        onConfirm();
        onClose();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-3xl bg-[var(--bg-card)] border border-[var(--border-color)] shadow-2xl p-6 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-2xl bg-red-500/15 border border-red-500/25 flex items-center justify-center text-red-500 shrink-0">
                            <AlertTriangle className="size-5" />
                        </div>
                        <div>
                            <h3 className="text-base font-extrabold text-[var(--text-main)]">
                                Leave Classroom?
                            </h3>
                            <p className="text-xs text-[var(--text-muted)]">
                                You are about to disconnect from <strong>{classroomCode}</strong>.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-white/5 cursor-pointer"
                        aria-label="Close modal"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    To prevent accidentally leaving your classroom, type the verification text below exactly as shown:
                </p>

                <div className="px-4 py-3 rounded-2xl bg-[var(--bg-main)] border border-dashed border-red-500/30 text-center select-all">
                    <span className="font-mono text-lg font-black tracking-widest text-red-400">
                        {challenge}
                    </span>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                    <input
                        type="text"
                        value={typed}
                        onChange={(e) => setTyped(e.target.value)}
                        placeholder={`Type ${challenge} to confirm`}
                        autoFocus
                        className="w-full px-4 py-3 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-color)] text-sm font-bold text-[var(--text-main)] focus:outline-none focus:border-red-500 uppercase tracking-wider"
                    />

                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 py-2.5 rounded-2xl border border-[var(--border-color)] text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={!isMatched}
                            className="flex-1 py-2.5 rounded-2xl bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-extrabold transition-all cursor-pointer"
                        >
                            Confirm Leave
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
