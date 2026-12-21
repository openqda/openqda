<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use OwenIt\Auditing\Contracts\Auditable;

class Variable extends Model implements Auditable
{
    use HasUuids, \OwenIt\Auditing\Auditable;

    private const TRANSCRIPTION_METADATA_NAMES = [
        'atrain_file_id',
        'atrain_length',
        'transcription_job_status',
    ];

    protected $primaryKey = 'id';

    public $incrementing = false;

    protected $fillable = [
        'source_id',
        'project_id',
        'guid',
        'name',
        'type_of_variable',
        'description',
        'text_value',
        'boolean_value',
        'integer_value',
        'float_value',
        'date_value',
        'datetime_value',
    ];

    protected $casts = [
        'date_value' => 'datetime',
        'datetime_value' => 'datetime',
    ];

    public function scopeWithoutTranscriptionMetadata(Builder $query): Builder
    {
        return $query->whereNotIn('name', self::TRANSCRIPTION_METADATA_NAMES);
    }

    public static function isTranscriptionMetadataName(string $name): bool
    {
        return in_array(strtolower($name), self::TRANSCRIPTION_METADATA_NAMES, true);
    }

    /**
     * Get the source that owns the variable.
     */
    public function source(): BelongsTo
    {
        return $this->belongsTo(Source::class, 'source_id');
    }
}
