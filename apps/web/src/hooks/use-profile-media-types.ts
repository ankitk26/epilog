import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { userProfileQueryOptions } from "@/queries/user-profile";
import { mediaTypes } from "@/types";

export function useProfileMediaTypes() {
	const { data, isPending } = useQuery(userProfileQueryOptions);

	const enabled = useMemo(
		() =>
			data
				? mediaTypes.filter((type) => data.mediaTypes.includes(type))
				: [...mediaTypes],
		[data],
	);

	return {
		enabled,
		defaultMediaType: data?.defaultMediaType,
		isReady: !isPending,
	};
}
