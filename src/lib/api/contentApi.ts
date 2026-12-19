import apiClient from "./axiosInstance";
import type {
    PaginatedResponse,
    ContentListParams,
    MusicListParams,
    GuidedSessionListParams,
    EnvSoundListParams,
    EnvVisualListParams,
    AdminMusic,
    AdminMindSession,
    AdminEnvironmentSound,
    AdminEnvironmentVisual,
    AdminMind,
    AnyContentItem,
    ContentTypeEndpoint,
    ContentType,
    ContentStatusChangeRequest,
    ContentStatus,
    ContentApprovalRequest,
    BulkActionRequest,
    BulkActionResponse,
    AdminCategory,
    AdminState,
    AdminEffect,
    SubCategory,
    SubCategoryListParams,
    SubCategoryCreateRequest,
    SoundLayer,
    SessionStep,
    ReorderStepsRequest,
} from "./types";

/**
 * Content Management API Service
 *
 * CRUD for Music, Guided Sessions, Env Sounds, Env Visuals.
 * Sub-resources: sound layers, session steps.
 * Cross-type: unified list, status change, duplicate, bulk actions.
 * Categories management.
 */

// Type-specific endpoint map
const CONTENT_ENDPOINTS: Record<ContentTypeEndpoint, string> = {
    music: "admin/content/music/",
    "guided-sessions": "admin/content/guided-sessions/",
    "env-sounds": "admin/content/env-sounds/",
    "env-visuals": "admin/content/env-visuals/",
};

const contentApi = {
    // ── Unified / Cross-Type ────────────────────────────────────────────

    /** Get all content across types (unified list). */
    getAll: async (
        params?: ContentListParams,
    ): Promise<PaginatedResponse<AnyContentItem>> => {
        const response = await apiClient.get<PaginatedResponse<AnyContentItem>>(
            "admin/content/",
            { params },
        );
        return response.data;
    },

    /** Change content status (published / draft / archived / review). */
    changeStatus: async (
        type: ContentType,
        id: number,
        data: ContentStatusChangeRequest,
    ): Promise<void> => {
        // This endpoint takes the underscore type (music / mind_session / env_sound / env_visual),
        // NOT the dashed collection slug — "env-sounds" returns 400 "Invalid content type."
        await apiClient.patch(`admin/content/${type}/${id}/status/`, data);
    },

    /** Duplicate content – creates a draft copy, returns the new item. */
    duplicate: async (
        type: ContentType,
        id: number,
    ): Promise<AnyContentItem> => {
        const typeSlug = type === "mind_session" ? "guided-sessions"
            : type === "env_sound" ? "env-sounds"
            : type === "env_visual" ? "env-visuals"
            : type === "minds" ? "minds"
            : type;
        const response = await apiClient.post<AnyContentItem>(
            `admin/content/${typeSlug}/${id}/duplicate/`,
        );
        return response.data;
    },

    /** Approve or reject a content item from the validation queue. */
    approveContent: async (
        typeSlug: "minds" | "music" | "guided-sessions" | "env-sounds" | "env-visuals",
        id: number,
        data: ContentApprovalRequest,
    ): Promise<AnyContentItem> => {
        const response = await apiClient.patch<AnyContentItem>(
            `admin/content/${typeSlug}/${id}/`,
            data,
        );
        return response.data;
    },

    /** Approve or reject a Mind submitted as a Mind Player Original candidate. A normal
     * status PATCH is refused for candidates ("Use the Original review endpoint"). */
    reviewOriginal: async (id: number, data: { is_approved: boolean; rejection_reason?: string | null }): Promise<void> => {
        await apiClient.post(`admin/content/minds/${id}/approve-original/`, data);
    },

    /** Partial update of one item of any content type — used by bulk actions
     * (status / scheduled date / access). */
    patchItem: async (
        type: ContentType,
        id: number,
        data: Partial<{ status: ContentStatus; published_at: string | null; is_premium: boolean; access_levels: number[] }>,
    ): Promise<void> => {
        const typeSlug = type === "mind_session" ? "guided-sessions"
            : type === "env_sound" ? "env-sounds"
            : type === "env_visual" ? "env-visuals"
            : type;
        await apiClient.patch(`admin/content/${typeSlug}/${id}/`, data);
    },

    /** Bulk action on many content items in one request (max 500 items, per-item results). */
    bulkAction: async (data: BulkActionRequest): Promise<BulkActionResponse> => {
        const response = await apiClient.post<BulkActionResponse>("admin/content/bulk-action/", data);
        return response.data;
    },

    // ── Music ───────────────────────────────────────────────────────────

    music: {
        list: async (
            params?: MusicListParams,
        ): Promise<PaginatedResponse<AdminMusic>> => {
            const response = await apiClient.get<PaginatedResponse<AdminMusic>>(
                CONTENT_ENDPOINTS.music,
                { params },
            );
            return response.data;
        },

        get: async (id: number): Promise<AdminMusic> => {
            const response = await apiClient.get<AdminMusic>(
                `admin/content/music/${id}/`,
            );
            return response.data;
        },

        create: async (data: FormData | Partial<AdminMusic>): Promise<AdminMusic> => {
            const response = await apiClient.post<AdminMusic>(
                CONTENT_ENDPOINTS.music,
                data,
            );
            return response.data;
        },

        update: async (
            id: number,
            data: Partial<AdminMusic>,
        ): Promise<AdminMusic> => {
            const response = await apiClient.patch<AdminMusic>(
                `admin/content/music/${id}/`,
                data,
            );
            return response.data;
        },

        delete: async (id: number): Promise<void> => {
            await apiClient.delete(`admin/content/music/${id}/`);
        },
    },

    // ── Guided Sessions ─────────────────────────────────────────────────

    guidedSessions: {
        list: async (
            params?: GuidedSessionListParams,
        ): Promise<PaginatedResponse<AdminMindSession>> => {
            const response = await apiClient.get<PaginatedResponse<AdminMindSession>>(
                CONTENT_ENDPOINTS["guided-sessions"],
                { params },
            );
            return response.data;
        },

        get: async (id: number): Promise<AdminMindSession> => {
            const response = await apiClient.get<AdminMindSession>(
                `admin/content/guided-sessions/${id}/`,
            );
            return response.data;
        },

        create: async (
            data: FormData | Partial<AdminMindSession>,
        ): Promise<AdminMindSession> => {
            const response = await apiClient.post<AdminMindSession>(
                CONTENT_ENDPOINTS["guided-sessions"],
                data,
            );
            return response.data;
        },

        update: async (
            id: number,
            data: Partial<AdminMindSession>,
        ): Promise<AdminMindSession> => {
            const response = await apiClient.patch<AdminMindSession>(
                `admin/content/guided-sessions/${id}/`,
                data,
            );
            return response.data;
        },

        delete: async (id: number): Promise<void> => {
            await apiClient.delete(`admin/content/guided-sessions/${id}/`);
        },

        // Steps sub-resource
        getSteps: async (sessionId: number): Promise<SessionStep[]> => {
            const response = await apiClient.get<SessionStep[]>(
                `admin/content/guided-sessions/${sessionId}/steps/`,
            );
            return response.data;
        },

        createStep: async (
            sessionId: number,
            data: Partial<SessionStep>,
        ): Promise<SessionStep> => {
            const response = await apiClient.post<SessionStep>(
                `admin/content/guided-sessions/${sessionId}/steps/`,
                data,
            );
            return response.data;
        },

        updateStep: async (
            sessionId: number,
            stepId: number,
            data: Partial<SessionStep>,
        ): Promise<SessionStep> => {
            const response = await apiClient.put<SessionStep>(
                `admin/content/guided-sessions/${sessionId}/steps/${stepId}/`,
                data,
            );
            return response.data;
        },

        deleteStep: async (sessionId: number, stepId: number): Promise<void> => {
            await apiClient.delete(
                `admin/content/guided-sessions/${sessionId}/steps/${stepId}/`,
            );
        },

        reorderSteps: async (
            sessionId: number,
            data: ReorderStepsRequest,
        ): Promise<void> => {
            await apiClient.patch(
                `admin/content/guided-sessions/${sessionId}/steps/reorder/`,
                data,
            );
        },
    },

    // ── Environment Sounds ──────────────────────────────────────────────

    envSounds: {
        list: async (
            params?: EnvSoundListParams,
        ): Promise<PaginatedResponse<AdminEnvironmentSound>> => {
            const response = await apiClient.get<PaginatedResponse<AdminEnvironmentSound>>(
                CONTENT_ENDPOINTS["env-sounds"],
                { params },
            );
            return response.data;
        },

        get: async (id: number): Promise<AdminEnvironmentSound> => {
            const response = await apiClient.get<AdminEnvironmentSound>(
                `admin/content/env-sounds/${id}/`,
            );
            return response.data;
        },

        create: async (
            data: FormData | Partial<AdminEnvironmentSound>,
        ): Promise<AdminEnvironmentSound> => {
            const response = await apiClient.post<AdminEnvironmentSound>(
                CONTENT_ENDPOINTS["env-sounds"],
                data,
            );
            return response.data;
        },

        update: async (
            id: number,
            data: Partial<AdminEnvironmentSound>,
        ): Promise<AdminEnvironmentSound> => {
            const response = await apiClient.patch<AdminEnvironmentSound>(
                `admin/content/env-sounds/${id}/`,
                data,
            );
            return response.data;
        },

        delete: async (id: number): Promise<void> => {
            await apiClient.delete(`admin/content/env-sounds/${id}/`);
        },

        // Layers sub-resource
        getLayers: async (soundId: number): Promise<SoundLayer[]> => {
            const response = await apiClient.get<SoundLayer[]>(
                `admin/content/env-sounds/${soundId}/layers/`,
            );
            return response.data;
        },

        createLayer: async (
            soundId: number,
            data: Partial<SoundLayer>,
        ): Promise<SoundLayer> => {
            const response = await apiClient.post<SoundLayer>(
                `admin/content/env-sounds/${soundId}/layers/`,
                data,
            );
            return response.data;
        },

        deleteLayer: async (soundId: number, layerId: number): Promise<void> => {
            await apiClient.delete(
                `admin/content/env-sounds/${soundId}/layers/${layerId}/`,
            );
        },
    },

    // ── Environment Visuals ─────────────────────────────────────────────

    envVisuals: {
        list: async (
            params?: EnvVisualListParams,
        ): Promise<PaginatedResponse<AdminEnvironmentVisual>> => {
            const response = await apiClient.get<PaginatedResponse<AdminEnvironmentVisual>>(
                CONTENT_ENDPOINTS["env-visuals"],
                { params },
            );
            return response.data;
        },

        get: async (id: number): Promise<AdminEnvironmentVisual> => {
            const response = await apiClient.get<AdminEnvironmentVisual>(
                `admin/content/env-visuals/${id}/`,
            );
            return response.data;
        },

        create: async (
            data: FormData | Partial<AdminEnvironmentVisual>,
        ): Promise<AdminEnvironmentVisual> => {
            const response = await apiClient.post<AdminEnvironmentVisual>(
                CONTENT_ENDPOINTS["env-visuals"],
                data,
            );
            return response.data;
        },

        update: async (
            id: number,
            data: Partial<AdminEnvironmentVisual>,
        ): Promise<AdminEnvironmentVisual> => {
            const response = await apiClient.patch<AdminEnvironmentVisual>(
                `admin/content/env-visuals/${id}/`,
                data,
            );
            return response.data;
        },

        delete: async (id: number): Promise<void> => {
            await apiClient.delete(`admin/content/env-visuals/${id}/`);
        },
    },

    // ── Minds ───────────────────────────────────────────────────────────

    minds: {
        list: async (params?: ContentListParams): Promise<PaginatedResponse<AdminMind>> => {
            const response = await apiClient.get<PaginatedResponse<AdminMind>>(
                "admin/content/minds/",
                { params },
            );
            return response.data;
        },

        get: async (id: number): Promise<AdminMind> => {
            const response = await apiClient.get<AdminMind>(`admin/content/minds/${id}/`);
            return response.data;
        },

        create: async (data: FormData | Partial<AdminMind>): Promise<AdminMind> => {
            const response = await apiClient.post<AdminMind>("admin/content/minds/", data);
            return response.data;
        },

        update: async (id: number, data: FormData | Partial<AdminMind>): Promise<AdminMind> => {
            const response = await apiClient.patch<AdminMind>(`admin/content/minds/${id}/`, data);
            return response.data;
        },

        delete: async (id: number): Promise<void> => {
            await apiClient.delete(`admin/content/minds/${id}/`);
        },
    },

    // ── Sub-categories ──────────────────────────────────────────────────

    subCategories: {
        list: async (params: SubCategoryListParams): Promise<PaginatedResponse<SubCategory>> => {
            const response = await apiClient.get<PaginatedResponse<SubCategory>>(
                "admin/content/sub-categories/",
                { params },
            );
            return response.data;
        },

        create: async (data: SubCategoryCreateRequest): Promise<SubCategory> => {
            const response = await apiClient.post<SubCategory>(
                "admin/content/sub-categories/",
                data,
            );
            return response.data;
        },

        update: async (id: number, data: { name: string }): Promise<SubCategory> => {
            const response = await apiClient.patch<SubCategory>(
                `admin/content/sub-categories/${id}/`,
                data,
            );
            return response.data;
        },

        delete: async (id: number): Promise<void> => {
            await apiClient.delete(`admin/content/sub-categories/${id}/`);
        },
    },

    // ── Categories ──────────────────────────────────────────────────────

    categories: {
        list: async (params?: ContentListParams): Promise<PaginatedResponse<AdminCategory>> => {
            const response = await apiClient.get<PaginatedResponse<AdminCategory>>(
                "admin/content/categories/",
                { params },
            );
            return response.data;
        },

        get: async (id: number, params?: { type?: string }): Promise<AdminCategory> => {
            const response = await apiClient.get<AdminCategory>(
                `admin/content/categories/${id}/`,
                { params },
            );
            return response.data;
        },

        create: async (
            data: { name: string; language?: string },
            params?: { type?: string },
        ): Promise<AdminCategory> => {
            const response = await apiClient.post<AdminCategory>(
                "admin/content/categories/",
                data,
                { params },
            );
            return response.data;
        },

        update: async (
            id: number,
            data: { name: string; language?: string },
            params?: { type?: string },
        ): Promise<AdminCategory> => {
            const response = await apiClient.put<AdminCategory>(
                `admin/content/categories/${id}/`,
                data,
                { params },
            );
            return response.data;
        },

        delete: async (id: number, params?: { type?: string }): Promise<void> => {
            await apiClient.delete(`admin/content/categories/${id}/`, { params });
        },
    },

    // ── States (shared, admin-manageable taxonomy) ───────────────────────

    states: {
        list: async (params?: { size?: number; page?: number }): Promise<PaginatedResponse<AdminState>> => {
            const response = await apiClient.get<PaginatedResponse<AdminState>>(
                "admin/content/states/",
                { params },
            );
            return response.data;
        },

        create: async (data: { name: string }): Promise<AdminState> => {
            const response = await apiClient.post<AdminState>(
                "admin/content/states/",
                data,
            );
            return response.data;
        },

        update: async (id: number, data: { name: string }): Promise<AdminState> => {
            const response = await apiClient.put<AdminState>(
                `admin/content/states/${id}/`,
                data,
            );
            return response.data;
        },

        delete: async (id: number): Promise<void> => {
            await apiClient.delete(`admin/content/states/${id}/`);
        },
    },

    // ── Effects (shared, admin-manageable taxonomy) ──────────────────────

    effects: {
        list: async (params?: { size?: number; page?: number }): Promise<PaginatedResponse<AdminEffect>> => {
            const response = await apiClient.get<PaginatedResponse<AdminEffect>>(
                "admin/content/effects/",
                { params },
            );
            return response.data;
        },

        create: async (data: { name: string }): Promise<AdminEffect> => {
            const response = await apiClient.post<AdminEffect>(
                "admin/content/effects/",
                data,
            );
            return response.data;
        },

        update: async (id: number, data: { name: string }): Promise<AdminEffect> => {
            const response = await apiClient.put<AdminEffect>(
                `admin/content/effects/${id}/`,
                data,
            );
            return response.data;
        },

        delete: async (id: number): Promise<void> => {
            await apiClient.delete(`admin/content/effects/${id}/`);
        },
    },
};

export default contentApi;
