using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using MilkyVerse.Api.Data;
using MilkyVerse.Api.DTOs;
using MilkyVerse.Api.Models;

namespace MilkyVerse.Api.Services.AI;

public class RagSearchHit
{
    public int ChunkId { get; set; }
    public string DocumentTitle { get; set; } = string.Empty;
    public string SourceType { get; set; } = "knowledge";
    public string Content { get; set; } = string.Empty;
    public double Score { get; set; }
}

public class RagStatusDto
{
    public bool Enabled { get; set; } = true;
    public int DocumentCount { get; set; }
    public int ChunkCount { get; set; }
    public int EmbeddingCount { get; set; }
    public int FaqCount { get; set; }
    public string EmbeddingModel { get; set; } = "milky-vi-ngram-256";
    public int Dimensions { get; set; } = 256;
}

public interface IRagKnowledgeService
{
    Task EnsureKnowledgeIndexedAsync(CancellationToken ct = default);
    Task<RagStatusDto> ReindexKnowledgeBaseAsync(CancellationToken ct = default);
    Task<RagStatusDto> GetStatusAsync(CancellationToken ct = default);
    Task<List<RagSearchHit>> RetrieveAsync(string query, int topK = 3, double minScore = 0.20, CancellationToken ct = default);
    Task<string> BuildRagPromptContextAsync(string query, int topK = 3, CancellationToken ct = default);
}

public class RagKnowledgeService : IRagKnowledgeService
{
    private const int VectorDimensions = 256;
    private const string LocalProvider = "LocalHashVector256";
    private const string LocalModel = "milky-vi-ngram-256";

    private readonly MilkyVerseDbContext _db;
    private readonly ILogger<RagKnowledgeService> _logger;
    private static volatile bool _tablesChecked;

    public RagKnowledgeService(MilkyVerseDbContext db, ILogger<RagKnowledgeService> logger)
    {
        _db = db;
        _logger = logger;
    }

    public async Task EnsureKnowledgeIndexedAsync(CancellationToken ct = default)
    {
        await EnsureTablesExistAsync(ct);

        bool hasDocs = await _db.AIKnowledgeDocuments.AnyAsync(ct);
        bool hasChunks = await _db.AIKnowledgeChunks.AnyAsync(ct);
        bool hasEmbeddings = await _db.AIEmbeddings.AnyAsync(ct);
        bool hasFaqs = await _db.AIFaqs.AnyAsync(ct);

        if (!hasDocs || !hasChunks || !hasEmbeddings)
        {
            await SeedAndIndexDefaultDocumentsAsync(ct);
        }

        if (!hasFaqs)
        {
            await SeedDefaultFaqsAsync(ct);
        }
    }

    public async Task<RagStatusDto> ReindexKnowledgeBaseAsync(CancellationToken ct = default)
    {
        await EnsureTablesExistAsync(ct);

        var oldEmbeddings = await _db.AIEmbeddings.ToListAsync(ct);
        var oldChunks = await _db.AIKnowledgeChunks.ToListAsync(ct);
        var oldDocs = await _db.AIKnowledgeDocuments.ToListAsync(ct);

        if (oldEmbeddings.Count > 0) _db.AIEmbeddings.RemoveRange(oldEmbeddings);
        if (oldChunks.Count > 0) _db.AIKnowledgeChunks.RemoveRange(oldChunks);
        if (oldDocs.Count > 0) _db.AIKnowledgeDocuments.RemoveRange(oldDocs);
        await _db.SaveChangesAsync(ct);

        await SeedAndIndexDefaultDocumentsAsync(ct);
        if (!await _db.AIFaqs.AnyAsync(ct))
        {
            await SeedDefaultFaqsAsync(ct);
        }

        return await GetStatusAsync(ct);
    }

    public async Task<RagStatusDto> GetStatusAsync(CancellationToken ct = default)
    {
        await EnsureKnowledgeIndexedAsync(ct);

        var sampleEmb = await _db.AIEmbeddings.AsNoTracking().FirstOrDefaultAsync(ct);
        return new RagStatusDto
        {
            Enabled = true,
            DocumentCount = await _db.AIKnowledgeDocuments.CountAsync(ct),
            ChunkCount = await _db.AIKnowledgeChunks.CountAsync(ct),
            EmbeddingCount = await _db.AIEmbeddings.CountAsync(ct),
            FaqCount = await _db.AIFaqs.CountAsync(f => f.IsActive, ct),
            EmbeddingModel = sampleEmb?.Model ?? LocalModel,
            Dimensions = sampleEmb?.Dimensions ?? VectorDimensions
        };
    }

    public async Task<List<RagSearchHit>> RetrieveAsync(
        string query,
        int topK = 3,
        double minScore = 0.20,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(query)) return new List<RagSearchHit>();

        await EnsureKnowledgeIndexedAsync(ct);

        var queryVec = ComputeNormalizedVector(query);
        var hits = new List<RagSearchHit>();

        // 1. Vector cosine similarity over AIEmbeddings + AIKnowledgeChunks
        var chunksWithEmbeddings = await _db.AIEmbeddings
            .AsNoTracking()
            .Include(e => e.Chunk)
                .ThenInclude(c => c!.Document)
            .ToListAsync(ct);

        foreach (var emb in chunksWithEmbeddings)
        {
            if (emb.Chunk == null || string.IsNullOrWhiteSpace(emb.Chunk.Content)) continue;
            var vec = DeserializeVector(emb.VectorJson);
            if (vec.Length != queryVec.Length) continue;

            double sim = CosineSimilarity(queryVec, vec);
            if (sim >= minScore)
            {
                hits.Add(new RagSearchHit
                {
                    ChunkId = emb.ChunkId,
                    DocumentTitle = emb.Chunk.Document?.Title ?? "Tri thức MilkyVerse",
                    SourceType = emb.Chunk.Document?.SourceType ?? "knowledge",
                    Content = emb.Chunk.Content,
                    Score = Math.Round(sim, 4)
                });
            }
        }

        // 2. Vector cosine similarity over active AIFAQs
        var faqs = await _db.AIFaqs
            .AsNoTracking()
            .Where(f => f.IsActive)
            .ToListAsync(ct);

        foreach (var faq in faqs)
        {
            var faqVec = ComputeNormalizedVector($"{faq.Question} {faq.Answer}");
            double sim = CosineSimilarity(queryVec, faqVec);
            if (sim >= minScore + 0.05)
            {
                hits.Add(new RagSearchHit
                {
                    ChunkId = -faq.Id,
                    DocumentTitle = $"FAQ: {faq.Question}",
                    SourceType = "faq",
                    Content = faq.Answer,
                    Score = Math.Round(sim, 4)
                });
            }
        }

        return hits
            .OrderByDescending(h => h.Score)
            .Take(Math.Clamp(topK, 1, 8))
            .ToList();
    }

    public async Task<string> BuildRagPromptContextAsync(string query, int topK = 3, CancellationToken ct = default)
    {
        var hits = await RetrieveAsync(query, topK: topK, minScore: 0.22, ct: ct);
        if (hits.Count == 0) return string.Empty;

        var sb = new StringBuilder();
        sb.AppendLine();
        sb.AppendLine("NGỮ CẢNH TRI THỨC TRUY XUẤT TỪ RAG (Sử dụng khi liên quan trực tiếp đến câu hỏi của khách):");
        for (int i = 0; i < hits.Count; i++)
        {
            var h = hits[i];
            sb.AppendLine($"[{i + 1}] ({h.DocumentTitle} | độ tương đồng {h.Score:0.00}): {h.Content}");
        }
        return sb.ToString();
    }

    private async Task EnsureTablesExistAsync(CancellationToken ct)
    {
        if (_tablesChecked || !_db.Database.IsRelational()) return;

        try
        {
            if (_db.Database.IsSqlite())
            {
                await _db.Database.ExecuteSqlRawAsync(@"
CREATE TABLE IF NOT EXISTS AIKnowledgeDocuments (
    Id INTEGER PRIMARY KEY AUTOINCREMENT,
    Title TEXT NOT NULL,
    SourceType TEXT NOT NULL DEFAULT 'manual',
    SourcePath TEXT NULL,
    ContentHash TEXT NULL,
    Status TEXT NOT NULL DEFAULT 'Indexed',
    CreatedAt TEXT NOT NULL,
    UpdatedAt TEXT NULL
);
CREATE TABLE IF NOT EXISTS AIKnowledgeChunks (
    Id INTEGER PRIMARY KEY AUTOINCREMENT,
    DocumentId INTEGER NOT NULL,
    ChunkIndex INTEGER NOT NULL,
    Content TEXT NOT NULL,
    TokenCount INTEGER NOT NULL DEFAULT 0,
    MetadataJson TEXT NULL,
    CreatedAt TEXT NOT NULL,
    FOREIGN KEY (DocumentId) REFERENCES AIKnowledgeDocuments(Id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS AIEmbeddings (
    Id INTEGER PRIMARY KEY AUTOINCREMENT,
    ChunkId INTEGER NOT NULL UNIQUE,
    Provider TEXT NOT NULL,
    Model TEXT NOT NULL,
    Dimensions INTEGER NOT NULL,
    VectorJson TEXT NOT NULL,
    CreatedAt TEXT NOT NULL,
    FOREIGN KEY (ChunkId) REFERENCES AIKnowledgeChunks(Id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS AIFAQs (
    Id INTEGER PRIMARY KEY AUTOINCREMENT,
    Question TEXT NOT NULL,
    Answer TEXT NOT NULL,
    Category TEXT NOT NULL DEFAULT 'General',
    IsActive INTEGER NOT NULL DEFAULT 1,
    CreatedAt TEXT NOT NULL,
    UpdatedAt TEXT NULL
);", ct);
            }
            _tablesChecked = true;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "[RAG] Could not auto-create RAG tables (may already exist).");
        }
    }

    private async Task SeedAndIndexDefaultDocumentsAsync(CancellationToken ct)
    {
        var docs = GetDefaultKnowledgeDocuments();
        foreach (var (title, sourceType, chunks) in docs)
        {
            var joined = string.Join("\n", chunks);
            var hash = ComputeSha256(joined);

            var doc = new AIKnowledgeDocument
            {
                Title = title,
                SourceType = sourceType,
                SourcePath = "builtin://milkyverse-rag",
                ContentHash = hash,
                Status = "Indexed",
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            _db.AIKnowledgeDocuments.Add(doc);
            await _db.SaveChangesAsync(ct);

            for (int i = 0; i < chunks.Length; i++)
            {
                var content = chunks[i].Trim();
                var chunk = new AIKnowledgeChunk
                {
                    DocumentId = doc.Id,
                    ChunkIndex = i,
                    Content = content,
                    TokenCount = content.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length,
                    MetadataJson = JsonSerializer.Serialize(new { title, sourceType, chunkIndex = i }),
                    CreatedAt = DateTime.UtcNow
                };
                _db.AIKnowledgeChunks.Add(chunk);
                await _db.SaveChangesAsync(ct);

                var vec = ComputeNormalizedVector($"{title} {content}");
                _db.AIEmbeddings.Add(new AIEmbedding
                {
                    ChunkId = chunk.Id,
                    Provider = LocalProvider,
                    Model = LocalModel,
                    Dimensions = VectorDimensions,
                    VectorJson = JsonSerializer.Serialize(vec),
                    CreatedAt = DateTime.UtcNow
                });
            }

            await _db.SaveChangesAsync(ct);
        }

        _logger.LogInformation("[RAG] Indexed {DocCount} knowledge documents into AIKnowledgeDocuments/Chunks/Embeddings.", docs.Length);
    }

    private async Task SeedDefaultFaqsAsync(CancellationToken ct)
    {
        var faqs = new[]
        {
            new AIFaq
            {
                Category = "StoreInfo",
                Question = "Quán MilkyVerse mở cửa mấy giờ? Giao hàng mất bao lâu và phí ship bao nhiêu?",
                Answer = "MilkyVerse mở cửa từ 08:00 đến 22:00 hằng ngày (kể cả Thứ 7, Chủ nhật). Thời gian giao hàng nội thành từ 20–35 phút. Phí ship tiêu chuẩn 15.000đ và miễn phí giao hàng (Freeship) cho đơn từ 200.000đ hoặc khi áp mã FREESHIP (đơn từ 99.000đ)."
            },
            new AIFaq
            {
                Category = "Payment",
                Question = "MilkyVerse hỗ trợ những hình thức thanh toán nào? Đơn thanh toán QR quá hạn thì sao?",
                Answer = "MilkyVerse hỗ trợ 2 hình thức: (1) Tiền mặt khi nhận hàng (COD) — đơn không bị tự hủy và chỉ chuyển Paid khi Shipper thu tiền; (2) Chuyển khoản VietQR TPBank tự động qua SePay — hệ thống tự động xác nhận qua Webhook ngay khi nhận tiền, đơn chờ thanh toán QR quá 15 phút sẽ tự động hủy."
            },
            new AIFaq
            {
                Category = "Policy",
                Question = "Chính sách hủy đơn, đổi trả và bảo quản trà sữa MilkyVerse như thế nào?",
                Answer = "Khách hàng có thể tự hủy đơn khi đơn còn ở trạng thái Chờ xác nhận (PendingConfirmation / Pending) hoặc Đã xác nhận trước khi bếp pha chế. Nếu giao sai món, thiếu topping hoặc đổ vỡ, MilkyVerse hỗ trợ đổi mới 100% miễn phí trong 30 phút. Trà sữa ngon nhất khi dùng trong 2 giờ kể từ lúc pha chế."
            },
            new AIFaq
            {
                Category = "Loyalty",
                Question = "Chính sách tích điểm thành viên và các mã giảm giá đang có tại MilkyVerse là gì?",
                Answer = "Các mã ưu đãi đang áp dụng: MILKYNEW (giảm 20% cho đơn từ 50.000đ), FREESHIP (giảm 15.000đ phí ship cho đơn từ 99.000đ), AIBARISTA (giảm 30.000đ cho đơn từ 120.000đ). Khách hàng đăng nhập sẽ tự động tích lũy lịch sử đơn hàng và hạng thành viên (Loyalty)."
            }
        };

        _db.AIFaqs.AddRange(faqs);
        await _db.SaveChangesAsync(ct);
    }

    private static (string Title, string SourceType, string[] Chunks)[] GetDefaultKnowledgeDocuments() =>
        new[]
        {
            (
                "Thông tin cửa hàng & Giao hàng MilkyVerse",
                "policy",
                new[]
                {
                    "MilkyVerse là thương hiệu trà sữa và đồ uống thủ công pha chế tươi mỗi ngày. Giờ mở cửa từ 08:00 đến 22:00 tất cả các ngày trong tuần. Đặt hàng trực tuyến qua website hoặc tại quầy POS.",
                    "Giao hàng nội thành nhanh chóng trong 20–35 phút. Phí vận chuyển tiêu chuẩn là 15.000đ, miễn phí giao hàng tự động cho đơn hàng từ 200.000đ trở lên. Khách có thể theo dõi trạng thái đơn và thông tin Shipper trực tiếp ở mục Đơn hàng (/orders)."
                }
            ),
            (
                "Chính sách thanh toán COD, VietQR SePay & Hủy đơn",
                "policy",
                new[]
                {
                    "Thanh toán COD (tiền mặt khi nhận hàng): Đơn bắt đầu ở trạng thái Chờ xác nhận (PendingConfirmation) và Chưa thanh toán (Unpaid). Đơn COD không bị hủy tự động sau 15 phút; thanh toán chỉ chuyển sang Đã thanh toán (Paid) khi Shipper giao thành công và xác nhận thu đủ tiền.",
                    "Thanh toán VietQR SePay: Hệ thống sinh mã QR ngân hàng TPBank gắn mã đơn hàng duy nhất, có hiệu lực 15 phút. Ngay khi chuyển khoản thành công, Webhook SePay tự động xác nhận đơn sang Đã xác nhận & Đã thanh toán. Quá 15 phút chưa thanh toán, dịch vụ nền tự động hủy đơn.",
                    "Chính sách hủy đơn & bảo hành đồ uống: Khách được hủy đơn trước khi bếp bắt đầu pha chế (Preparing). Nếu đồ uống bị sai độ ngọt/đá, thiếu topping hoặc đổ vỡ trong quá trình vận chuyển, MilkyVerse cam kết pha lại và giao bù miễn phí."
                }
            ),
            (
                "Cẩm nang sức khỏe, dinh dưỡng & An toàn dị ứng MilkyVerse",
                "nutrition",
                new[]
                {
                    "Khi trời lạnh, bị ho, đau họng hoặc rát cổ: Nên chọn mức 0% đá (uống ấm) hoặc 30% đá (ít đá), tránh các dòng Soda có gas hay Đá xay lạnh buốt. Gợi ý phù hợp là trà đào cam sả, trà tắc mật ong, cacao sữa hoặc trà sữa ô long dịu ấm.",
                    "Khi uống buổi tối hoặc sợ mất ngủ: Nên chọn đồ uống 0% caffeine như nước ép trái cây tươi, sữa tươi trân châu đường đen, sữa chua hoặc soda trái cây, tránh cà phê, hồng trà đậm và matcha.",
                    "Khi ăn kiêng, giảm cân hoặc Eat Clean: Nên chọn mức 0% hoặc 30% đường, ưu tiên trà nguyên chất, nước ép tươi hoặc sữa hạt (sữa yến mạch, sữa hạnh nhân) trong DIY Drink Studio, hạn chế kem cheese và sữa đặc.",
                    "Quy tắc an toàn dị ứng: Khách dị ứng sữa bò/lactose nên chọn trà trái cây, trà nguyên chất hoặc DIY dùng sữa yến mạch/hạnh nhân. Khách dị ứng chanh/cam/tắc tuyệt đối tránh nhóm trà chanh, trà tắc, nước cam và soda chanh."
                }
            ),
            (
                "Hướng dẫn DIY Drink Studio & Tùy biến đồ uống",
                "guide",
                new[]
                {
                    "DIY Drink Studio (/diy) cho phép tự thiết kế ly trà sữa cá nhân hóa gồm: Cốt trà (Hồng trà 28.000đ, Trà xanh lài 28.000đ, Trà Ô long 32.000đ, Matcha Uji 36.000đ), Sữa (Sữa tươi 12.000đ, Sữa đặc 10.000đ, Sữa yến mạch 18.000đ, Sữa hạnh nhân 18.000đ), Size M (+0đ) hoặc Size L (+8.000đ), mức đường/đá 0%–100% và hơn 20 loại topping.",
                    "Khách hàng có thể lưu công thức DIY yêu thích vào tài khoản để đặt lại nhanh trong những lần sau, hoặc nhắn trực tiếp cho Milky AI Barista tính giá và thêm vào giỏ hàng."
                }
            ),
            (
                "Chương trình khuyến mãi & Mã giảm giá MilkyVerse",
                "promo",
                new[]
                {
                    "Các mã khuyến mãi chính thức của MilkyVerse: MILKYNEW giảm 20% cho đơn từ 50.000đ; FREESHIP giảm 15.000đ phí vận chuyển cho đơn từ 99.000đ; AIBARISTA giảm 30.000đ cho đơn từ 120.000đ. Nhập mã tại trang Giỏ hàng (/cart) hoặc Thanh toán (/checkout) để hệ thống tự động xác thực."
                }
            )
        };

    // =========================================================================
    // VECTOR EMBEDDING (256-dim L2-normalized Vietnamese Unigram + Bigram + Char 3-gram)
    // =========================================================================
    public static float[] ComputeNormalizedVector(string text)
    {
        var vec = new float[VectorDimensions];
        if (string.IsNullOrWhiteSpace(text)) return vec;

        var ascii = VietnameseNlpHelper.RemoveDiacritics(VietnameseNlpHelper.NormalizeNfc(text));
        var tokens = Regex.Split(ascii, @"[^a-z0-9]+")
            .Where(t => t.Length >= 2)
            .ToList();

        // 1. Word unigrams (weight 2.0)
        foreach (var tk in tokens)
        {
            AddFeature(vec, "w:" + tk, 2.0f);

            // 2. Character 3-grams for typo/morphology resilience (weight 0.6)
            if (tk.Length >= 3)
            {
                for (int i = 0; i <= tk.Length - 3; i++)
                {
                    AddFeature(vec, "c:" + tk.Substring(i, 3), 0.6f);
                }
            }
        }

        // 3. Word bigrams for phrase semantics (weight 2.5, e.g. "huy don", "bao quan", "phi ship", "mo cua")
        for (int i = 0; i < tokens.Count - 1; i++)
        {
            AddFeature(vec, "b:" + tokens[i] + "_" + tokens[i + 1], 2.5f);
        }

        // L2 normalize
        double normSq = 0;
        for (int i = 0; i < vec.Length; i++) normSq += vec[i] * vec[i];
        double norm = Math.Sqrt(normSq);
        if (norm > 1e-9)
        {
            for (int i = 0; i < vec.Length; i++) vec[i] = (float)(vec[i] / norm);
        }

        return vec;
    }

    private static void AddFeature(float[] vec, string feature, float weight)
    {
        uint h = Fnv1aHash(feature);
        int idx = (int)(h % VectorDimensions);
        float sign = ((h >> 16) & 1) == 0 ? 1.0f : -1.0f;
        vec[idx] += sign * weight;
    }

    private static uint Fnv1aHash(string input)
    {
        const uint offset = 2166136261;
        const uint prime = 16777619;
        uint hash = offset;
        foreach (char c in input)
        {
            hash ^= c;
            hash *= prime;
        }
        return hash;
    }

    public static double CosineSimilarity(float[] a, float[] b)
    {
        if (a.Length != b.Length || a.Length == 0) return 0;
        double dot = 0;
        for (int i = 0; i < a.Length; i++) dot += a[i] * b[i];
        return Math.Clamp(dot, 0.0, 1.0);
    }

    private static float[] DeserializeVector(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<float[]>(json) ?? Array.Empty<float>();
        }
        catch
        {
            return Array.Empty<float>();
        }
    }

    private static string ComputeSha256(string text)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(text));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }
}

/// <summary>
/// Modular IAgentTool cho phép LLM hoặc Orchestrator chủ động truy xuất kho tri thức RAG của MilkyVerse.
/// </summary>
public class SearchKnowledgeBaseTool : IAgentTool
{
    private readonly IRagKnowledgeService _ragService;

    public SearchKnowledgeBaseTool(IRagKnowledgeService ragService)
    {
        _ragService = ragService;
    }

    public string Name => "search_knowledge_base";
    public string Description => "Tìm kiếm tri thức MilkyVerse bằng RAG (Vector Cosine Similarity) cho các câu hỏi về chính sách giao hàng, giờ mở cửa, thanh toán COD/SePay, hủy đơn, bảo quản, dinh dưỡng, dị ứng, hướng dẫn DIY và khuyến mãi.";

    public Dictionary<string, AIToolParameterSchema> Parameters => new(StringComparer.OrdinalIgnoreCase)
    {
        ["query"] = new() { Type = "string", Description = "Câu hỏi hoặc chủ đề cần tra cứu trong kho tri thức RAG" },
        ["topK"] = new() { Type = "integer", Description = "Số đoạn tri thức tối đa trả về (1..5, mặc định 3)" }
    };

    public List<string> RequiredParameters => new() { "query" };

    public async Task<AgentToolOutput> ExecuteAsync(
        Dictionary<string, JsonElement> args,
        AgentToolContext context,
        CancellationToken ct = default)
    {
        var query = AgentToolArgParser.GetString(args, "query") ?? string.Empty;
        var topK = Math.Clamp(AgentToolArgParser.GetInt(args, "topK") ?? 3, 1, 5);

        if (string.IsNullOrWhiteSpace(query))
        {
            return AgentToolOutput.Fail("INVALID_QUERY", "Vui lòng cung cấp nội dung cần tra cứu.");
        }

        var hits = await _ragService.RetrieveAsync(query, topK: topK, minScore: 0.18, ct: ct);
        return AgentToolOutput.Ok(new
        {
            count = hits.Count,
            results = hits.Select(h => new
            {
                title = h.DocumentTitle,
                sourceType = h.SourceType,
                score = h.Score,
                content = h.Content
            })
        }, hits.Count > 0
            ? $"Truy xuất RAG tìm thấy {hits.Count} đoạn tri thức liên quan (điểm cao nhất: {hits[0].Score:0.00})."
            : "Không tìm thấy đoạn tri thức RAG khớp trực tiếp.");
    }
}
