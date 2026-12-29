"""Near-duplicate grouping, so that variants of one message never straddle a split."""

from collections.abc import Sequence

import numpy as np
from numpy.typing import NDArray
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from sklearn.feature_extraction.text import TfidfVectorizer

_CHUNK = 1000


def near_duplicate_pairs(
    texts: Sequence[str], threshold: float
) -> tuple[NDArray[np.int64], NDArray[np.int64]]:
    """Index pairs (i < j) whose character n-gram cosine similarity reaches the threshold."""
    vectors = TfidfVectorizer(
        analyzer="char_wb", ngram_range=(3, 4), dtype=np.float32, use_idf=False
    ).fit_transform(texts)
    transposed = vectors.T.tocsr()
    left, right = [], []
    for start in range(0, len(texts), _CHUNK):
        similarity = (vectors[start : start + _CHUNK] @ transposed).tocoo()
        rows = similarity.row + start
        keep = (similarity.data >= threshold) & (rows < similarity.col)
        left.append(rows[keep].astype(np.int64))
        right.append(similarity.col[keep].astype(np.int64))
    return np.concatenate(left), np.concatenate(right)


def resembling(
    texts: Sequence[str], references: Sequence[str], threshold: float
) -> NDArray[np.bool_]:
    """Mask of texts that closely resemble any reference text."""
    left, right = near_duplicate_pairs([*references, *texts], threshold)
    crossing = (left < len(references)) & (right >= len(references))
    mask = np.zeros(len(texts), dtype=np.bool_)
    mask[right[crossing] - len(references)] = True
    return mask


def group_near_duplicates(
    texts: Sequence[str], templates: Sequence[str | None], threshold: float
) -> NDArray[np.int64]:
    """Connected components over near-duplicate pairs and shared synthetic templates."""
    left, right = near_duplicate_pairs(texts, threshold)
    first: dict[str, int] = {}
    links = [(first.setdefault(t, i), i) for i, t in enumerate(templates) if t is not None]
    if links:
        extra = np.array(links, dtype=np.int64)
        left, right = np.concatenate([left, extra[:, 0]]), np.concatenate([right, extra[:, 1]])
    graph = coo_matrix((np.ones(len(left), dtype=np.int8), (left, right)), shape=(len(texts),) * 2)
    labels: NDArray[np.int64] = connected_components(graph, directed=False)[1].astype(np.int64)
    return labels
