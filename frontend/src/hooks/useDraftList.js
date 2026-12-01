import { useEffect, useState } from "react";
import { fetchDraftList } from "../services/api";

export default function useDraftList(filters, refreshKey = 0) {
  const query = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== "" && value !== null && value !== undefined));
  const paramsKey = new URLSearchParams(query).toString();
  const queryKey = `${paramsKey}|${refreshKey}`;
  const [result, setResult] = useState({ key: "", documents: [], pagination: null, error: "" });

  useEffect(() => {
    let active = true;
    fetchDraftList(Object.fromEntries(new URLSearchParams(paramsKey)))
      .then((response) => {
        if (active) setResult({ key: queryKey, documents: response.data, pagination: response.pagination, error: "" });
      })
      .catch((error) => {
        if (active) setResult({ key: queryKey, documents: [], pagination: null, error: error.message });
      });
    return () => { active = false; };
  }, [paramsKey, queryKey]);

  const current = result.key === queryKey;
  return {
    documents: current ? result.documents : [],
    pagination: current ? result.pagination : null,
    error: current ? result.error : "",
    isLoading: !current,
  };
}
