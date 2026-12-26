import { coc } from "../../../shared/lib/gameSystem.ts";
import { useEffect, useMemo, useState } from "react";
import {
	matchesMonsterSearch,
	type BestiaryFavorite,
	type BestiaryMonster,
} from "../../../entities/bestiary/index.js";
import { objectMatchesSearch } from "../../../shared/lib/index.js";
import {
	filterBestiaryMonsters,
	getNextBestiarySortOrder,
	sortBestiaryMonsters,
	type BestiarySortOrder,
} from "../model.js";

export interface UseBestiaryMonsterListOptions {
	allMonsters: BestiaryMonster[];
	debouncedSearch: string;
	favorites: BestiaryFavorite[];
	isDetailedSearch: boolean;
	selectedSources: string[];
	sourceFilter: string;
}

export function useBestiaryMonsterList({
	allMonsters,
	debouncedSearch,
	favorites,
	isDetailedSearch,
	selectedSources,
	sourceFilter,
}: UseBestiaryMonsterListOptions) {
	const [monsters, setMonsters] = useState<BestiaryMonster[]>([]);
	const [onlyFavorites, setOnlyFavorites] = useState(false);
	const [sortOrder, setSortOrder] = useState<BestiarySortOrder>("none");
	const displayedMonsters = useMemo(
		() => coc && sortOrder !== "none"
			? [...monsters].sort((a,b) => (Number(a.dex || 0) - Number(b.dex || 0)) * (sortOrder === "desc" ? -1 : 1))
			: sortBestiaryMonsters(monsters, sortOrder),
		[monsters, sortOrder],
	);

	useEffect(() => {
		const filtered = filterBestiaryMonsters(allMonsters, {
			selectedSources,
			sourceFilter,
			onlyFavorites,
			favorites,
			search: debouncedSearch,
			isDetailedSearch,
			matchesDetailedSearch: objectMatchesSearch,
			matchesSimpleSearch: matchesMonsterSearch,
		});
		setMonsters(filtered);
	}, [
		allMonsters,
		debouncedSearch,
		favorites,
		isDetailedSearch,
		onlyFavorites,
		selectedSources,
		sourceFilter,
	]);

	const toggleSort = () => {
		setSortOrder(getNextBestiarySortOrder);
	};

	return {
		displayedMonsters,
		onlyFavorites,
		setOnlyFavorites,
		sortOrder,
		toggleSort,
	};
}
