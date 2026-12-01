
export default async function handler(request, response) {
  // Apenas aceitar pedidos GET
  if (request.method !== "GET") {
    return response.status(405).json({
      error: "Método não permitido"
    });
  }

  // Verificar se a chave existe na Vercel
  const apiKey = process.env.YOUTUBE_API_KEY;

  if (!apiKey) {
    return response.status(500).json({
      error: "Chave da API não configurada no servidor"
    });
  }

  // Obter o termo de pesquisa
  const query = String(request.query.q || "").trim();

  if (!query) {
    return response.status(400).json({
      error: "Escreve o nome de uma música ou artista"
    });
  }

  if (query.length > 200) {
    return response.status(400).json({
      error: "Pesquisa demasiado longa"
    });
  }

  try {
    const params = new URLSearchParams({
      part: "snippet",
      type: "video",
      q: query,
      maxResults: "15",
      videoEmbeddable: "true",
      key: apiKey
    });

    const youtubeResponse = await fetch(
      "https://www.googleapis.com/youtube/v3/search?" +
      params.toString()
    );

    const data = await youtubeResponse.json();

    if (!youtubeResponse.ok) {
      return response.status(youtubeResponse.status).json({
        error: "O YouTube não conseguiu concluir a pesquisa",
        details: data.error?.message || "Erro desconhecido"
      });
    }

    const results = (data.items || []).map(item => ({
      id: item.id.videoId,
      title: item.snippet.title,
      artist: item.snippet.channelTitle,
      description: item.snippet.description,
      thumbnail:
        item.snippet.thumbnails?.high?.url ||
        item.snippet.thumbnails?.medium?.url ||
        item.snippet.thumbnails?.default?.url,
      publishedAt: item.snippet.publishedAt,
      source: "YouTube"
    }));

    return response.status(200).json({
      results,
      total: results.length
    });

  } catch (error) {
    return response.status(500).json({
      error: "Erro de ligação ao YouTube"
    });
  }
}

