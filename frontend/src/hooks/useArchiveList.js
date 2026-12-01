import { useEffect, useState } from "react";
import { fetchDocumentList } from "../services/api";

export default function useArchiveList(kind, filters) {
  const query = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== "" && value !== null && value !== undefined));
  const queryKey = `${kind}:${new URLSearchParams(query).toString()}`;
  const [result, setResult] = useState({ key: "", documents: [], pagination: null, error: "" });

  useEffect(() => {
    let active = true;
    const requestQuery = Object.fromEntries(new URLSearchParams(queryKey.slice(kind.length + 1)));
    fetchDocumentList(kind, requestQuery).then((response) => {
      if (active) setResult({ key: queryKey, documents: response.data, pagination: response.pagination, error: "" });
    }).catch((error) => {
      if (active) setResult({ key: queryKey, documents: [], pagination: null, error: error.message });
    });
    return () => { active = false; };
  }, [kind, queryKey]);

  const isCurrentResult = result.key === queryKey;
  return {
    documents: isCurrentResult ? result.documents : [],
    pagination: isCurrentResult ? result.pagination : null,
    error: isCurrentResult ? result.error : "",
    isLoading: !isCurrentResult,
  };
}
