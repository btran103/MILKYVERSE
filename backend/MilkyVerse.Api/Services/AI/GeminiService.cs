using System.Text;
using System.Text.Json;

namespace MilkyVerse.Api.Services.AI;

public class LlmFunctionCall
{
    public string CallId { get; set; } = Guid.NewGuid().ToString("N");
    public string Name { get; set; } = string.Empty;
    public Dictionary<string, JsonElement> Arguments { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public string RawArgumentsJson { get; set; } = "{}";
}

public class LlmToolResponseItem
{
    public string CallId { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string ArgumentsJson { get; set; } = "{}";
    public object ResponseData { get; set; } = new { };
}

public class LlmToolTurnBatch
{
    public string? RawModelContentJson { get; set; }
    public List<LlmToolResponseItem> Executions { get; set; } = new();
}

public class LlmChatHistoryTurn
{
    public string Role { get; set; } = "user"; // "user" or "assistant"
    public string Content { get; set; } = string.Empty;
}

public class LlmTurnRequest
{
    public string ApiKey { get; set; } = string.Empty;
    public string Provider { get; set; } = "Google Gemini API";
    public string Model { get; set; } = "gemini-2.5-flash";
    public string SystemPrompt { get; set; } = string.Empty;
    public string UserMessage { get; set; } = string.Empty;
    public List<LlmChatHistoryTurn> History { get; set; } = new();
    public List<LlmToolResponseItem> PreviousToolExecutions { get; set; } = new();
    public List<LlmToolTurnBatch> ToolTurnBatches { get; set; } = new();
    public string UserRole { get; set; } = "Customer";
    public bool DisableTools { get; set; }
}

public class LlmTurnResponse
{
    public bool Success { get; set; } = true;
    public string TextReply { get; set; } = string.Empty;
    public List<LlmFunctionCall> FunctionCalls { get; set; } = new();
    public string UsedModel { get; set; } = "gemini-2.5-flash";
    public string? RawModelContentJson { get; set; }
    public string? ErrorMessage { get; set; }
    public bool HasFunctionCalls => FunctionCalls.Count > 0;
}

public interface IGeminiService
{
    Task<LlmTurnResponse> GenerateTurnAsync(LlmTurnRequest request, CancellationToken cancellationToken = default);
}

public class GeminiService : IGeminiService
{
    private readonly HttpClient _httpClient;
    private readonly IToolRegistry _toolRegistry;
    private readonly ILogger<GeminiService> _logger;

    public GeminiService(IHttpClientFactory httpClientFactory, IToolRegistry toolRegistry, ILogger<GeminiService> logger)
    {
        _httpClient = httpClientFactory.CreateClient();
        _httpClient.Timeout = TimeSpan.FromSeconds(15);
        _toolRegistry = toolRegistry;
        _logger = logger;
    }

    public async Task<LlmTurnResponse> GenerateTurnAsync(LlmTurnRequest request, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.ApiKey))
        {
            return new LlmTurnResponse
            {
                Success = false,
                ErrorMessage = "Chưa cấu hình API Key cho dịch vụ AI."
            };
        }

        var cleanKey = request.ApiKey.Trim();
        if (request.Provider.Contains("Groq", StringComparison.OrdinalIgnoreCase) ||
            request.Provider.Contains("OpenAI", StringComparison.OrdinalIgnoreCase) ||
            request.Provider.Contains("OpenRouter", StringComparison.OrdinalIgnoreCase) ||
            cleanKey.StartsWith("gsk_", StringComparison.OrdinalIgnoreCase) ||
            cleanKey.StartsWith("sk-", StringComparison.OrdinalIgnoreCase))
        {
            return await CallOpenAiCompatibleWithToolsAsync(request, cancellationToken);
        }

        return await CallGeminiWithFunctionCallingAsync(request, cancellationToken);
    }

    private static List<string> BuildCandidateGeminiModels(string? requestedModel)
    {
        var defaults = new[]
        {
            "gemini-2.5-flash",
            "gemini-2.5-flash-lite",
            "gemini-2.0-flash"
        };

        var list = new List<string>();
        if (!string.IsNullOrWhiteSpace(requestedModel) &&
            !requestedModel.Equals("gemini-4-hydrogen", StringComparison.OrdinalIgnoreCase) &&
            !requestedModel.StartsWith("gemini-3.", StringComparison.OrdinalIgnoreCase) &&
            !requestedModel.StartsWith("gemini-1.", StringComparison.OrdinalIgnoreCase))
        {
            list.Add(requestedModel.Trim());
        }

        foreach (var m in defaults)
        {
            if (!list.Contains(m, StringComparer.OrdinalIgnoreCase))
            {
                list.Add(m);
            }
        }

        return list;
    }

    private static string FormatFriendlyApiError(string providerLabel, string modelName, int statusCode, string errBody)
    {
        if (errBody.Contains("SERVICE_DISABLED", StringComparison.OrdinalIgnoreCase) ||
            errBody.Contains("aiplatform.googleapis.com", StringComparison.OrdinalIgnoreCase))
        {
            return $"API Key Google Cloud Express (AQ.*) hợp lệ nhưng dự án Google Cloud chưa bật Vertex AI / Agent Platform API (HTTP {statusCode}). Hãy bật 'aiplatform.googleapis.com' trong Google Cloud Console hoặc dán API Key Google AI Studio (AIza...) / Groq (gsk_...).";
        }

        if (errBody.Contains("API_KEY_INVALID", StringComparison.OrdinalIgnoreCase) || statusCode == 401)
        {
            return $"{providerLabel} từ chối API Key (HTTP {statusCode} - API_KEY_INVALID). Vui lòng kiểm tra lại key trong Cài đặt AI hoặc .env.local.";
        }

        var compact = errBody.Length > 260 ? errBody[..260] + "..." : errBody;
        return $"{providerLabel} ({modelName}) HTTP {statusCode}: {compact}";
    }

    private async Task<LlmTurnResponse> CallGeminiWithFunctionCallingAsync(LlmTurnRequest request, CancellationToken cancellationToken)
    {
        var cleanKey = request.ApiKey.Trim();
        bool isVertexExpress = cleanKey.StartsWith("AQ.", StringComparison.OrdinalIgnoreCase) ||
                               request.Provider.Contains("Vertex", StringComparison.OrdinalIgnoreCase);
        string providerLabel = isVertexExpress ? "Google Vertex AI Express" : "Google Gemini API";

        var candidateModels = BuildCandidateGeminiModels(request.Model);
        string? lastErrorMsg = null;

        var contents = new List<object>();

        // 1. Conversation history
        foreach (var h in request.History)
        {
            if (string.IsNullOrWhiteSpace(h.Content)) continue;
            contents.Add(new
            {
                role = string.Equals(h.Role, "user", StringComparison.OrdinalIgnoreCase) ? "user" : "model",
                parts = new[] { new { text = h.Content } }
            });
        }

        // 2. Current user message
        contents.Add(new
        {
            role = "user",
            parts = new[] { new { text = request.UserMessage } }
        });

        // 3. Intermediate Function Calls and Function Responses in the current agent loop
        if (request.ToolTurnBatches.Count > 0)
        {
            foreach (var batch in request.ToolTurnBatches)
            {
                bool addedRawModelContent = false;
                if (!string.IsNullOrWhiteSpace(batch.RawModelContentJson))
                {
                    try
                    {
                        var rawContentElem = JsonSerializer.Deserialize<JsonElement>(batch.RawModelContentJson);
                        contents.Add(rawContentElem);
                        addedRawModelContent = true;
                    }
                    catch
                    {
                        addedRawModelContent = false;
                    }
                }

                if (!addedRawModelContent)
                {
                    var callParts = batch.Executions.Select(exec =>
                    {
                        object parsedArgs;
                        try
                        {
                            parsedArgs = JsonSerializer.Deserialize<JsonElement>(exec.ArgumentsJson);
                        }
                        catch
                        {
                            parsedArgs = new { };
                        }

                        return (object)new
                        {
                            functionCall = new
                            {
                                name = exec.Name,
                                args = parsedArgs
                            }
                        };
                    }).ToArray();

                    contents.Add(new
                    {
                        role = "model",
                        parts = callParts
                    });
                }

                var responseParts = batch.Executions.Select(exec => (object)new
                {
                    functionResponse = new
                    {
                        name = exec.Name,
                        response = new
                        {
                            name = exec.Name,
                            content = exec.ResponseData
                        }
                    }
                }).ToArray();

                contents.Add(new
                {
                    role = isVertexExpress ? "user" : "function",
                    parts = responseParts
                });
            }
        }
        else
        {
            foreach (var exec in request.PreviousToolExecutions)
            {
                object parsedArgs;
                try
                {
                    parsedArgs = JsonSerializer.Deserialize<JsonElement>(exec.ArgumentsJson);
                }
                catch
                {
                    parsedArgs = new { };
                }

                contents.Add(new
                {
                    role = "model",
                    parts = new[]
                    {
                        new
                        {
                            functionCall = new
                            {
                                name = exec.Name,
                                args = parsedArgs
                            }
                        }
                    }
                });

                contents.Add(new
                {
                    role = isVertexExpress ? "user" : "function",
                    parts = new[]
                    {
                        new
                        {
                            functionResponse = new
                            {
                                name = exec.Name,
                                response = new
                                {
                                    name = exec.Name,
                                    content = exec.ResponseData
                                }
                            }
                        }
                    }
                });
            }
        }

        var toolsPayload = request.DisableTools ? null : _toolRegistry.BuildGeminiToolsDeclaration(request.UserRole);

        foreach (var modelName in candidateModels)
        {
            if (cancellationToken.IsCancellationRequested) break;

            try
            {
                var endpoint = isVertexExpress
                    ? $"https://aiplatform.googleapis.com/v1beta1/publishers/google/models/{modelName}:generateContent"
                    : $"https://generativelanguage.googleapis.com/v1beta/models/{modelName}:generateContent";

                // Disable hidden thinking on Gemini 2.5 models so responses return in ~1-2s instead of 8-15s
                bool supportsThinkingBudget = modelName.StartsWith("gemini-2.5", StringComparison.OrdinalIgnoreCase);

                object generationConfig = toolsPayload != null
                    ? (supportsThinkingBudget
                        ? new
                        {
                            temperature = 0.3,
                            maxOutputTokens = 900,
                            thinkingConfig = new { thinkingBudget = 0 }
                        }
                        : new
                        {
                            temperature = 0.3,
                            maxOutputTokens = 900
                        })
                    : (supportsThinkingBudget
                        ? new
                        {
                            temperature = 0.2,
                            maxOutputTokens = 128,
                            thinkingConfig = new { thinkingBudget = 0 }
                        }
                        : new
                        {
                            temperature = 0.2,
                            maxOutputTokens = 128
                        });

                object payload = toolsPayload != null
                    ? new
                    {
                        systemInstruction = new
                        {
                            role = "system",
                            parts = new[] { new { text = request.SystemPrompt } }
                        },
                        contents = contents,
                        tools = toolsPayload,
                        generationConfig = generationConfig
                    }
                    : new
                    {
                        systemInstruction = new
                        {
                            role = "system",
                            parts = new[] { new { text = request.SystemPrompt } }
                        },
                        contents = contents,
                        generationConfig = generationConfig
                    };

                using var attemptCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                attemptCts.CancelAfter(TimeSpan.FromSeconds(8));

                using var reqMsg = new HttpRequestMessage(HttpMethod.Post, endpoint);
                reqMsg.Headers.Add("x-goog-api-key", cleanKey);
                reqMsg.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

                var httpRes = await _httpClient.SendAsync(reqMsg, attemptCts.Token);

                if (!httpRes.IsSuccessStatusCode)
                {
                    var errBody = await httpRes.Content.ReadAsStringAsync(cancellationToken);
                    var statusCode = (int)httpRes.StatusCode;
                    var formattedErr = FormatFriendlyApiError(providerLabel, modelName, statusCode, errBody);

                    // Fail fast only on key/auth/service-disabled errors; allow fallback on 404/429/5xx or model-unsupported 400
                    if (statusCode == 401 ||
                        statusCode == 403 ||
                        errBody.Contains("API_KEY_INVALID", StringComparison.OrdinalIgnoreCase) ||
                        errBody.Contains("SERVICE_DISABLED", StringComparison.OrdinalIgnoreCase))
                    {
                        return new LlmTurnResponse
                        {
                            Success = false,
                            ErrorMessage = formattedErr
                        };
                    }

                    lastErrorMsg = formattedErr;
                    _logger.LogWarning("{Provider} model {Model} returned HTTP {Status}, trying next fallback model.", providerLabel, modelName, statusCode);
                    continue;
                }

                var rawJson = await httpRes.Content.ReadAsStringAsync(cancellationToken);
                using var doc = JsonDocument.Parse(rawJson);

                var result = new LlmTurnResponse
                {
                    Success = true,
                    UsedModel = modelName
                };

                if (doc.RootElement.TryGetProperty("candidates", out var candidates) && candidates.GetArrayLength() > 0)
                {
                    var firstCandidate = candidates[0];
                    if (firstCandidate.TryGetProperty("content", out var contentElem))
                    {
                        result.RawModelContentJson = contentElem.GetRawText();

                        if (contentElem.TryGetProperty("parts", out var partsElem))
                        {
                            var textBuilder = new StringBuilder();
                            foreach (var part in partsElem.EnumerateArray())
                            {
                                // Skip internal reasoning/thought text parts so only final user-facing text & function calls are extracted
                                if (part.TryGetProperty("thought", out var thoughtFlag) &&
                                    thoughtFlag.ValueKind == JsonValueKind.True &&
                                    !part.TryGetProperty("functionCall", out _))
                                {
                                    continue;
                                }

                                if (part.TryGetProperty("functionCall", out var fnCall))
                                {
                                    var fnName = fnCall.GetProperty("name").GetString() ?? "";
                                    var argsDict = new Dictionary<string, JsonElement>(StringComparer.OrdinalIgnoreCase);
                                    string rawArgs = "{}";

                                    if (fnCall.TryGetProperty("args", out var argsElem) && argsElem.ValueKind == JsonValueKind.Object)
                                    {
                                        rawArgs = argsElem.GetRawText();
                                        foreach (var prop in argsElem.EnumerateObject())
                                        {
                                            argsDict[prop.Name] = prop.Value.Clone();
                                        }
                                    }

                                    result.FunctionCalls.Add(new LlmFunctionCall
                                    {
                                        Name = fnName,
                                        Arguments = argsDict,
                                        RawArgumentsJson = rawArgs
                                    });
                                }
                                else if (part.TryGetProperty("text", out var textElem))
                                {
                                    textBuilder.Append(textElem.GetString());
                                }
                            }

                            result.TextReply = textBuilder.ToString().Trim();
                        }
                    }
                }

                return result;
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                lastErrorMsg = "Yêu cầu tới AI bị hủy hoặc hết thời gian chờ.";
                break;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "{Provider} model {Model} call failed, trying next fallback if available.", providerLabel, modelName);
                lastErrorMsg = ex.Message;
            }
        }

        return new LlmTurnResponse
        {
            Success = false,
            ErrorMessage = lastErrorMsg ?? $"Không thể kết nối tới {providerLabel}."
        };
    }

    private async Task<LlmTurnResponse> CallOpenAiCompatibleWithToolsAsync(LlmTurnRequest request, CancellationToken cancellationToken)
    {
        try
        {
            var cleanKey = request.ApiKey.Trim();
            bool isGroq = request.Provider.Contains("Groq", StringComparison.OrdinalIgnoreCase) ||
                          cleanKey.StartsWith("gsk_", StringComparison.OrdinalIgnoreCase);
            bool isOpenRouter = request.Provider.Contains("OpenRouter", StringComparison.OrdinalIgnoreCase) ||
                                cleanKey.StartsWith("sk-or-", StringComparison.OrdinalIgnoreCase);

            var endpoint = isGroq
                ? "https://api.groq.com/openai/v1/chat/completions"
                : isOpenRouter
                    ? "https://openrouter.ai/api/v1/chat/completions"
                    : "https://api.openai.com/v1/chat/completions";

            var usedModel = isGroq
                ? "llama-3.3-70b-versatile"
                : isOpenRouter
                    ? "google/gemini-4-hydrogen"
                    : "gpt-4o-mini";

            var messagesList = new List<object>
            {
                new { role = "system", content = request.SystemPrompt }
            };

            foreach (var h in request.History)
            {
                if (string.IsNullOrWhiteSpace(h.Content)) continue;
                messagesList.Add(new
                {
                    role = string.Equals(h.Role, "user", StringComparison.OrdinalIgnoreCase) ? "user" : "assistant",
                    content = h.Content
                });
            }

            messagesList.Add(new { role = "user", content = request.UserMessage });

            if (request.ToolTurnBatches.Count > 0)
            {
                foreach (var batch in request.ToolTurnBatches)
                {
                    var toolCallsArr = batch.Executions.Select(exec =>
                    {
                        var cid = string.IsNullOrWhiteSpace(exec.CallId) ? "call_" + exec.Name : exec.CallId;
                        return new
                        {
                            id = cid,
                            type = "function",
                            function = new
                            {
                                name = exec.Name,
                                arguments = exec.ArgumentsJson
                            }
                        };
                    }).ToArray();

                    messagesList.Add(new
                    {
                        role = "assistant",
                        content = (string?)null,
                        tool_calls = toolCallsArr
                    });

                    foreach (var exec in batch.Executions)
                    {
                        var cid = string.IsNullOrWhiteSpace(exec.CallId) ? "call_" + exec.Name : exec.CallId;
                        messagesList.Add(new
                        {
                            role = "tool",
                            tool_call_id = cid,
                            name = exec.Name,
                            content = JsonSerializer.Serialize(exec.ResponseData)
                        });
                    }
                }
            }
            else
            {
                foreach (var exec in request.PreviousToolExecutions)
                {
                    var callId = string.IsNullOrWhiteSpace(exec.CallId) ? "call_" + exec.Name : exec.CallId;
                    messagesList.Add(new
                    {
                        role = "assistant",
                        content = (string?)null,
                        tool_calls = new[]
                        {
                            new
                            {
                                id = callId,
                                type = "function",
                                function = new
                                {
                                    name = exec.Name,
                                    arguments = exec.ArgumentsJson
                                }
                            }
                        }
                    });

                    messagesList.Add(new
                    {
                        role = "tool",
                        tool_call_id = callId,
                        name = exec.Name,
                        content = JsonSerializer.Serialize(exec.ResponseData)
                    });
                }
            }

            var toolsPayload = request.DisableTools ? null : _toolRegistry.BuildOpenAiToolsDeclaration(request.UserRole);

            using var reqMsg = new HttpRequestMessage(HttpMethod.Post, endpoint);
            reqMsg.Headers.Add("Authorization", $"Bearer {cleanKey}");

            object reqBody = toolsPayload != null
                ? new
                {
                    model = usedModel,
                    messages = messagesList,
                    tools = toolsPayload,
                    tool_choice = "auto",
                    temperature = 0.35
                }
                : new
                {
                    model = usedModel,
                    messages = messagesList,
                    temperature = 0.2,
                    max_tokens = 128
                };

            reqMsg.Content = new StringContent(JsonSerializer.Serialize(reqBody), Encoding.UTF8, "application/json");

            var httpRes = await _httpClient.SendAsync(reqMsg, cancellationToken);
            if (!httpRes.IsSuccessStatusCode)
            {
                var errBody = await httpRes.Content.ReadAsStringAsync(cancellationToken);
                return new LlmTurnResponse
                {
                    Success = false,
                    ErrorMessage = $"{request.Provider} HTTP {(int)httpRes.StatusCode}: {errBody}"
                };
            }

            var json = await httpRes.Content.ReadAsStringAsync(cancellationToken);
            using var doc = JsonDocument.Parse(json);
            var messageElem = doc.RootElement.GetProperty("choices")[0].GetProperty("message");

            var response = new LlmTurnResponse
            {
                Success = true,
                UsedModel = usedModel
            };

            if (messageElem.TryGetProperty("content", out var contentElem) && contentElem.ValueKind == JsonValueKind.String)
            {
                response.TextReply = contentElem.GetString() ?? string.Empty;
            }

            if (messageElem.TryGetProperty("tool_calls", out var toolCallsElem) && toolCallsElem.ValueKind == JsonValueKind.Array)
            {
                foreach (var tc in toolCallsElem.EnumerateArray())
                {
                    var callId = tc.TryGetProperty("id", out var idEl) ? idEl.GetString() ?? Guid.NewGuid().ToString("N") : Guid.NewGuid().ToString("N");
                    var fn = tc.GetProperty("function");
                    var fnName = fn.GetProperty("name").GetString() ?? "";
                    var rawArgs = fn.TryGetProperty("arguments", out var argEl) ? argEl.GetString() ?? "{}" : "{}";

                    var argsDict = new Dictionary<string, JsonElement>(StringComparer.OrdinalIgnoreCase);
                    try
                    {
                        using var argsDoc = JsonDocument.Parse(rawArgs);
                        if (argsDoc.RootElement.ValueKind == JsonValueKind.Object)
                        {
                            foreach (var prop in argsDoc.RootElement.EnumerateObject())
                            {
                                argsDict[prop.Name] = prop.Value.Clone();
                            }
                        }
                    }
                    catch { }

                    response.FunctionCalls.Add(new LlmFunctionCall
                    {
                        CallId = callId,
                        Name = fnName,
                        Arguments = argsDict,
                        RawArgumentsJson = rawArgs
                    });
                }
            }

            return response;
        }
        catch (Exception ex)
        {
            return new LlmTurnResponse
            {
                Success = false,
                ErrorMessage = ex.Message
            };
        }
    }
}
