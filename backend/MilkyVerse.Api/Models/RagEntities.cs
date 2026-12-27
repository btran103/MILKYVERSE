using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace MilkyVerse.Api.Models;

[Table("AIKnowledgeDocuments")]
public class AIKnowledgeDocument
{
    [Key]
    public int Id { get; set; }

    [Required, MaxLength(255)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(50)]
    public string SourceType { get; set; } = "manual";

    [MaxLength(1000)]
    public string? SourcePath { get; set; }

    [MaxLength(64)]
    public string? ContentHash { get; set; }

    [MaxLength(30)]
    public string Status { get; set; } = "Indexed";

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }

    public ICollection<AIKnowledgeChunk> Chunks { get; set; } = new List<AIKnowledgeChunk>();
}

[Table("AIKnowledgeChunks")]
public class AIKnowledgeChunk
{
    [Key]
    public int Id { get; set; }

    public int DocumentId { get; set; }

    public int ChunkIndex { get; set; }

    [Required]
    public string Content { get; set; } = string.Empty;

    public int TokenCount { get; set; }

    public string? MetadataJson { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(DocumentId))]
    public AIKnowledgeDocument? Document { get; set; }

    public AIEmbedding? Embedding { get; set; }
}

[Table("AIEmbeddings")]
public class AIEmbedding
{
    [Key]
    public int Id { get; set; }

    public int ChunkId { get; set; }

    [MaxLength(50)]
    public string Provider { get; set; } = "LocalHashVector256";

    [MaxLength(150)]
    public string Model { get; set; } = "milky-vi-ngram-256";

    public int Dimensions { get; set; } = 256;

    [Required]
    public string VectorJson { get; set; } = "[]";

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(ChunkId))]
    public AIKnowledgeChunk? Chunk { get; set; }
}

[Table("AIFAQs")]
public class AIFaq
{
    [Key]
    public int Id { get; set; }

    [Required, MaxLength(1000)]
    public string Question { get; set; } = string.Empty;

    [Required]
    public string Answer { get; set; } = string.Empty;

    [MaxLength(100)]
    public string Category { get; set; } = "General";

    public bool IsActive { get; set; } = true;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
}
