import { useEffect, useState } from "react";
import { contentApi, apiClient } from "@/lib/api";
import type { AdminEnvironmentVisual, AdminEnvironmentSound } from "@/lib/api/types";
import type { SavedEnvironment } from "./types";
import { DEFAULT_VOLUME } from "./constants";
import { HOME_SCREEN_ONLY_TAG } from "@/lib/contentTags";
import { fetchAllGoals, fetchAllPages } from "@/lib/api/fetchAll";

type RawApiEnvironment = {
    id: number;
    env_visuals: { id: number; name: string; visual_file: string; image: string }[];
    env_sounds: { id: number; name: string; audio_clip: string; image: string }[];
    is_active: boolean;
    created_at: string;
};

/** Loads the visual/sound libraries, the goals needed for uploads, and any
 * previously-saved Home Screen environments. */
export function useHomeScreenEnvironmentsData() {
    const [envVisuals, setEnvVisuals] = useState<AdminEnvironmentVisual[]>([]);
    const [envSounds, setEnvSounds] = useState<AdminEnvironmentSound[]>([]);
    const [loadingVisuals, setLoadingVisuals] = useState(true);
    const [loadingSounds, setLoadingSounds] = useState(true);
    const [goalIds, setGoalIds] = useState<number[]>([]);
    const [savedEnvironments, setSavedEnvironments] = useState<SavedEnvironment[]>([]);
    const [activeEnvIds, setActiveEnvIds] = useState<Set<number>>(new Set());

    useEffect(() => {
        // Only the Home Screen Environments composer's own quick-uploads should be
        // pickable here — Content Management's curated library is a separate pool and
        // shouldn't surface in this picker. See src/lib/contentTags.ts.
        // Fetch every page: we filter client-side, so a single capped page could miss
        // tagged items sitting further back.
        fetchAllPages((page, size) => contentApi.envVisuals.list({ status: "published", page, size }))
            .then((all) => setEnvVisuals(all.filter((v) => v.tags?.includes(HOME_SCREEN_ONLY_TAG))))
            .catch(() => {})
            .finally(() => setLoadingVisuals(false));

        fetchAllPages((page, size) => contentApi.envSounds.list({ status: "published", page, size }))
            .then(setEnvSounds)
            .catch(() => {})
            .finally(() => setLoadingSounds(false));

        // Fetch goals so uploads can include the required goals[] field
        fetchAllGoals<{ id: number }>()
            .then((items) => setGoalIds(items.map((g) => g.id)))
            .catch(() => {});

        // Try to load previously saved environments
        // Every page: saving replaces the whole active set, so an environment
        // missed on a later page would be silently deactivated on save.
        fetchAllPages<RawApiEnvironment>((page, size) =>
            apiClient.get("explore/home-screen-environments/", { params: { page, size } }).then((res) => res.data))
            .then((raw) => {

                const mapped: SavedEnvironment[] = raw
                    .filter((e) => e.env_visuals?.length > 0)
                    .map((e) => ({
                        id: e.id,
                        visual: e.env_visuals[0] as unknown as AdminEnvironmentVisual,
                        sounds: (e.env_sounds ?? []).map((s) => ({
                            sound: s as unknown as AdminEnvironmentSound,
                            volume: DEFAULT_VOLUME,
                        })),
                    }));

                setSavedEnvironments(mapped);
                // Only count environments we actually list. An environment whose
                // visual was deleted is hidden above, so it must not be counted
                // (or re-saved) as active either.
                const listedIds = new Set(mapped.map((e) => e.id));
                const activeIds = raw.filter((e) => e.is_active && listedIds.has(e.id)).map((e) => e.id);
                if (activeIds.length > 0) setActiveEnvIds(new Set(activeIds));
            })
            .catch(() => {}); // endpoint may not exist yet
    }, []);

    return {
        envVisuals, setEnvVisuals,
        envSounds, setEnvSounds,
        loadingVisuals, loadingSounds,
        goalIds,
        savedEnvironments, setSavedEnvironments,
        activeEnvIds, setActiveEnvIds,
    };
}
