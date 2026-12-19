"use client";
import React, { useState, useEffect, useCallback } from "react";
import { Music2, Waves, Image as ImageIcon, Calendar, ChevronDown, Search, Loader2, XCircle, Tag } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import Button from "@/components/ui/button/Button";
import Label from "@/components/form/Label";
import { ValidationItemData } from "./ValidationItem";
import contentApi from "@/lib/api/contentApi";
import usersApi from "@/lib/api/usersApi";
import type { ContentVisibility, UserSearchResult, AdminCategory, ContentType } from "@/lib/api/types";
import { isPastDateTime, nowLocalTime, todayLocal } from "@/lib/dates";
import { fetchAllGoals, fetchAllPages } from "@/lib/api/fetchAll";
import { getApiErrorMessage } from "@/lib/api/errors";

const KIND_META: Record<string, { label: string; categoryType: ContentType; categoryField: string; icon: typeof Music2 }> = {
    "music": { label: "Music", categoryType: "music", categoryField: "music_category", icon: Music2 },
    "guided-sessions": { label: "Guided", categoryType: "mind_session", categoryField: "mind_session_category", icon: Music2 },
    "env-sounds": { label: "Sound", categoryType: "env_sound", categoryField: "category", icon: Waves },
    "env-visuals": { label: "Visual", categoryType: "env_visual", categoryField: "category", icon: ImageIcon },
};

interface PlaylistReviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    item: ValidationItemData | null;
    onApproved?: (id: string) => void;
    onRejected?: (id: string) => void;
}

const VISIBILITY_OPTIONS: { value: ContentVisibility; label: string }[] = [
    { value: "all", label: "All Users" },
    { value: "free", label: "Free Users" },
    { value: "premium", label: "Premium" },
    { value: "mind_expert", label: "Mind Experts" },
    { value: "b2b", label: "B2B" },
    { value: "restricted", label: "Restricted — Invite Only" },
];

const PlaylistReviewModal: React.FC<PlaylistReviewModalProps> = ({ isOpen, onClose, item, onApproved, onRejected }) => {
    const [visibility, setVisibility] = useState<ContentVisibility>("all");
    const [publishDate, setPublishDate] = useState("");
    const [publishTime, setPublishTime] = useState("");
    const [allowedUsers, setAllowedUsers] = useState<UserSearchResult[]>([]);
    const [userQuery, setUserQuery] = useState("");
    const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isRejecting, setIsRejecting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Which categories this playlist will appear under once published — e.g. a Music
    // playlist filed under "Piano", or a Guided playlist filed under "Meditation"/"Hypnosis".
    const [categoryOptions, setCategoryOptions] = useState<AdminCategory[]>([]);
    const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
    const [isLoadingCategories, setIsLoadingCategories] = useState(false);

    useEffect(() => {
        if (!isOpen) {
            setVisibility("all");
            setPublishDate("");
            setPublishTime("");
            setAllowedUsers([]);
            setUserQuery("");
            setSearchResults([]);
            setError(null);
            setCategoryOptions([]);
            setSelectedCategoryIds([]);
        }
    }, [isOpen]);

    const kindMeta = KIND_META[item?.contentKind ?? "music"];

    useEffect(() => {
        if (!isOpen || !item) return;
        setSelectedCategoryIds(item.categoryIds ?? []);
        setIsLoadingCategories(true);
        fetchAllPages((page, size) => contentApi.categories.list({ type: KIND_META[item.contentKind ?? "music"].categoryType, page, size }))
            .then(setCategoryOptions)
            .catch(() => setCategoryOptions([]))
            .finally(() => setIsLoadingCategories(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, item?.id]);

    const toggleCategory = (id: number) => {
        setSelectedCategoryIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
    };

    const searchDebounce = useCallback((q: string) => {
        if (!q.trim()) { setSearchResults([]); return; }
        const t = setTimeout(async () => {
            setIsSearching(true);
            try {
                const res = await usersApi.searchUsers(q, 20);
                setSearchResults(res.results.filter(r => !allowedUsers.some(u => u.id === r.id)));
            } catch { /* ignore */ } finally {
                setIsSearching(false);
            }
        }, 300);
        return () => clearTimeout(t);
    }, [allowedUsers]);

    useEffect(() => {
        if (visibility !== "restricted") { setSearchResults([]); return; }
        const cleanup = searchDebounce(userQuery);
        return cleanup;
    }, [userQuery, visibility, searchDebounce]);

    const addUser = (u: UserSearchResult) => {
        setAllowedUsers(prev => [...prev, u]);
        setUserQuery("");
        setSearchResults([]);
    };

    const removeUser = (id: number) => setAllowedUsers(prev => prev.filter(u => u.id !== id));

    const buildPublishedAt = () => {
        if (!publishDate) return undefined;
        const time = publishTime || "00:00";
        // Send as UTC ISO so the backend reads the admin's local time correctly
        return new Date(`${publishDate}T${time}:00`).toISOString();
    };

    const handleApprove = async () => {
        if (!item) return;
        if (publishDate && isPastDateTime(publishDate, publishTime)) { setError("The publish date and time must be in the future."); return; }
        setError(null);
        setIsSubmitting(true);
        try {
            const payload: Parameters<typeof contentApi.approveContent>[2] = {
                // A future publish date = Scheduled, which the backend stores as "review" + published_at.
                // Sending "published" with a future date is rejected with a 400 validation error.
                status: publishDate ? "review" : "published",
                visibility,
            };
            const publishedAt = buildPublishedAt();
            if (publishedAt) payload.published_at = publishedAt;
            if (visibility === "restricted") payload.allowed_user_ids = allowedUsers.map(u => u.id);
            const categoryField = KIND_META[item.contentKind ?? "music"].categoryField as "music_category" | "mind_session_category" | "category";
            payload[categoryField] = selectedCategoryIds;

            await contentApi.approveContent(item.contentKind ?? "music", Number(item.id), payload);
            onApproved?.(item.id);
            onClose();
        } catch (err) {
            setError(getApiErrorMessage(err, "Failed to approve. Please try again."));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleReject = async () => {
        if (!item) return;
        setError(null);
        setIsRejecting(true);
        try {
            await contentApi.approveContent(item.contentKind ?? "music", Number(item.id), { status: "archived" });
            onRejected?.(item.id);
            onClose();
        } catch {
            setError("Failed to reject. Please try again.");
        } finally {
            setIsRejecting(false);
        }
    };

    if (!item) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} className="max-w-[700px] m-4">
            <div className="relative flex flex-col w-full bg-white dark:bg-gray-900 rounded-[32px] p-10 overflow-hidden shadow-2xl">
                {/* Header */}
                <div className="mb-8">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                        Review Playlist: <span className="text-purple-600 font-extrabold">{item.title}</span>
                    </h2>
                </div>

                {/* Item Details */}
                <div className="flex gap-8 mb-8">
                    <div className="w-24 h-24 rounded-3xl bg-purple-100/50 dark:bg-purple-900/20 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0 border border-purple-50 dark:border-purple-900/30">
                        <kindMeta.icon className="w-12 h-12" />
                    </div>
                    <div className="space-y-2">
                        <div className="flex items-center gap-2">
                            <h3 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">{item.title}</h3>
                            <span className="px-2.5 py-1 bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 text-[9px] font-bold rounded-md uppercase tracking-wider border border-gray-200 dark:border-gray-700">
                                {item.category ?? "Playlist"}
                            </span>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">
                            by <span className="font-bold text-gray-800 dark:text-gray-200">{item.creator}</span>
                        </p>
                        <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed max-w-lg">{item.description}</p>
                        <div className="flex items-center gap-2 pt-1 text-[11px] text-gray-400 font-bold uppercase tracking-widest">
                            <span>{item.itemCount} items</span>
                            <span className="w-1.5 h-1.5 bg-gray-200 dark:bg-gray-800 rounded-full" />
                            <span>Created: {item.createdAt}</span>
                        </div>
                    </div>
                </div>

                <div className="space-y-6">
                    {/* Access Level */}
                    <div>
                        <Label className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1 mb-2">
                            Access Level <span className="text-red-500">*</span>
                        </Label>
                        <div className="relative">
                            <select
                                value={visibility}
                                onChange={e => setVisibility(e.target.value as ContentVisibility)}
                                className="w-full h-14 pl-6 pr-14 appearance-none bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl text-sm font-medium text-gray-700 dark:text-gray-200 hover:border-purple-200 dark:hover:border-purple-700 transition-all outline-none focus:ring-4 focus:ring-purple-500/5 cursor-pointer"
                            >
                                {VISIBILITY_OPTIONS.map(o => (
                                    <option key={o.value} value={o.value}>{o.label}</option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-6 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5 pointer-events-none" />
                        </div>
                    </div>

                    {/* Categories — which section(s) of the app this playlist will appear under */}
                    <div>
                        <Label className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1 mb-2">
                            Categories <span className="text-red-500">*</span>
                        </Label>
                        <p className="text-xs text-gray-400 mb-3">
                            Where this {kindMeta.label} playlist will appear once published.
                        </p>
                        {isLoadingCategories ? (
                            <div className="flex items-center gap-2 text-sm text-gray-400 py-2">
                                <Loader2 className="w-4 h-4 animate-spin" /> Loading categories…
                            </div>
                        ) : categoryOptions.length === 0 ? (
                            <p className="text-sm text-gray-400 py-2">No categories available for this content type.</p>
                        ) : (
                            <div className="flex flex-wrap gap-2">
                                {categoryOptions.map((cat) => {
                                    const isSelected = selectedCategoryIds.includes(cat.id);
                                    return (
                                        <button
                                            key={cat.id}
                                            type="button"
                                            onClick={() => toggleCategory(cat.id)}
                                            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium border transition-colors ${
                                                isSelected
                                                    ? "bg-purple-50 dark:bg-purple-900/20 border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300"
                                                    : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-purple-200 dark:hover:border-purple-700"
                                            }`}
                                        >
                                            <Tag className="w-3.5 h-3.5" />
                                            {cat.name}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Restricted user picker */}
                    {visibility === "restricted" && (
                        <div className="space-y-3">
                            <Label className="text-sm font-bold text-gray-900 dark:text-white">Allowed Users</Label>

                            {allowedUsers.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                    {allowedUsers.map(u => (
                                        <span key={u.id} className="flex items-center gap-1.5 px-3 py-1 bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 rounded-full text-xs font-medium border border-purple-200 dark:border-purple-800">
                                            {u.display_name}
                                            <button onClick={() => removeUser(u.id)} className="hover:text-purple-900 dark:hover:text-purple-100">
                                                <XCircle className="w-3.5 h-3.5" />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            )}

                            <div className="relative">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                                <input
                                    type="text"
                                    placeholder="Search users by name or email…"
                                    value={userQuery}
                                    onChange={e => setUserQuery(e.target.value)}
                                    className="w-full h-12 pl-10 pr-4 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 outline-none focus:ring-4 focus:ring-purple-500/5"
                                />
                                {isSearching && <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-gray-400" />}
                            </div>

                            {searchResults.length > 0 && (
                                <div className="border border-gray-100 dark:border-gray-700 rounded-2xl overflow-hidden divide-y divide-gray-50 dark:divide-gray-700/50">
                                    {searchResults.map(u => (
                                        <button
                                            key={u.id}
                                            onClick={() => addUser(u)}
                                            className="w-full flex items-center gap-3 px-5 py-3 text-sm text-left hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                                        >
                                            <div className="w-8 h-8 rounded-full bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center text-purple-600 dark:text-purple-400 text-xs font-bold shrink-0">
                                                {(u.display_name || u.email)[0].toUpperCase()}
                                            </div>
                                            <div>
                                                <p className="font-medium text-gray-900 dark:text-white">{u.display_name}</p>
                                                <p className="text-xs text-gray-400">{u.email}</p>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Schedule Publishing */}
                    <div className="bg-blue-50/20 dark:bg-blue-900/5 p-8 rounded-[32px] border border-blue-100/40 dark:border-blue-900/20 space-y-6">
                        <div className="flex items-center gap-3">
                            <Calendar className="w-5 h-5 text-purple-600" />
                            <h4 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wider">Schedule Publishing</h4>
                            <span className="text-xs text-gray-400">(optional)</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-gray-700 dark:text-gray-300">Publish Date</Label>
                                <input
                                    type="date"
                                    value={publishDate}
                                    min={todayLocal()}
                                    onChange={e => setPublishDate(e.target.value)}
                                    className="w-full h-14 px-5 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl text-sm text-gray-900 dark:text-gray-100 outline-none focus:ring-4 focus:ring-purple-500/5"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-gray-700 dark:text-gray-300">Publish Time</Label>
                                <input
                                    type="time"
                                    value={publishTime}
                                    min={publishDate === todayLocal() ? nowLocalTime() : undefined}
                                    onChange={e => setPublishTime(e.target.value)}
                                    className="w-full h-14 px-5 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl text-sm text-gray-900 dark:text-gray-100 outline-none focus:ring-4 focus:ring-purple-500/5"
                                />
                            </div>
                        </div>
                    </div>

                    {error && (
                        <p className="text-sm text-red-500 dark:text-red-400">{error}</p>
                    )}
                </div>

                {/* Footer */}
                <div className="flex justify-between items-center gap-4 mt-10 pt-8 border-t border-gray-50 dark:border-gray-800">
                    <button
                        onClick={handleReject}
                        disabled={isRejecting || isSubmitting}
                        className="flex items-center gap-2 px-6 py-3 rounded-2xl border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm font-bold hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-50 transition-colors"
                    >
                        {isRejecting && <Loader2 className="w-4 h-4 animate-spin" />}
                        Reject
                    </button>
                    <div className="flex gap-4">
                        <Button variant="outline" onClick={onClose} disabled={isSubmitting || isRejecting} className="px-10 rounded-2xl py-4 h-auto font-bold border-gray-200 text-gray-500 hover:bg-gray-50 hover:text-gray-700 transition-all">
                            Cancel
                        </Button>
                        <Button
                            onClick={handleApprove}
                            disabled={isSubmitting || isRejecting || selectedCategoryIds.length === 0 || (visibility === "restricted" && allowedUsers.length === 0)}
                            className="px-10 bg-[#9810FA] hover:bg-[#8000E0] text-white rounded-2xl py-4 h-auto font-bold border-none shadow-2xl shadow-purple-500/30 disabled:opacity-50 transition-all"
                        >
                            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Approve & Schedule"}
                        </Button>
                    </div>
                </div>
            </div>
        </Modal>
    );
};

export default PlaylistReviewModal;
