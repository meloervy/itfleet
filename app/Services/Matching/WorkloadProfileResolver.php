<?php

namespace App\Services\Matching;

use App\Models\RoleProfile;

class WorkloadProfileResolver
{
    /**
     * Priority order when multiple workload tags specify different scoring weight profiles.
     *
     * @var array<string, int>
     */
    private const WEIGHT_PROFILE_PRIORITY = [
        'creative' => 5,
        'developer' => 4,
        'data_analyst' => 3,
        'mobile_sales' => 2,
        'balanced' => 1,
    ];

    /**
     * Deterministic enterprise workflow & application catalog.
     *
     * Maps concrete daily apps/tasks directly to hardware specifications and scoring weights
     * without requiring LLM inference.
     *
     * @var array<string, array<string, mixed>>
     */
    public const CATALOG = [
        'office_suite' => [
            'id' => 'office_suite',
            'label' => 'Basic Office & Browser',
            'category' => 'Productivity',
            'apps' => 'Docs, Sheets, Email, Browser, PDF',
            'min_cpu_tier' => 'entry',
            'min_ram_gb' => 8,
            'min_storage_gb' => 256,
            'requires_gpu' => false,
            'min_gpu_tier' => 'none',
            'portability_required' => false,
            'weight_profile' => 'balanced',
            'keywords' => ['basic app', 'basic apps', 'office', 'google docs', 'ms word', 'word', 'email', 'gmail', 'outlook', 'browser', 'clerk', 'admin', 'reception', 'data entry', 'spreadsheet', 'typing'],
        ],
        'crm_erp_web' => [
            'id' => 'crm_erp_web',
            'label' => 'CRM, ERP & Cloud SaaS',
            'category' => 'Productivity',
            'apps' => 'Salesforce, SAP, HRIS, Accounting Web',
            'min_cpu_tier' => 'entry',
            'min_ram_gb' => 8,
            'min_storage_gb' => 256,
            'requires_gpu' => false,
            'min_gpu_tier' => 'none',
            'portability_required' => false,
            'weight_profile' => 'balanced',
            'keywords' => ['crm', 'erp', 'salesforce', 'sap', 'hris', 'quickbooks', 'xero', 'accounting', 'payroll', 'billing'],
        ],
        'customer_support' => [
            'id' => 'customer_support',
            'label' => 'Helpdesk, VoIP & Video Calls',
            'category' => 'Operations',
            'apps' => 'Zendesk, Zoom, Teams, Multi-Tab Web',
            'min_cpu_tier' => 'mid',
            'min_ram_gb' => 8,
            'min_storage_gb' => 256,
            'requires_gpu' => false,
            'min_gpu_tier' => 'none',
            'portability_required' => false,
            'weight_profile' => 'balanced',
            'keywords' => ['helpdesk', 'support', 'zendesk', 'freshdesk', 'voip', 'call center', 'zoom', 'teams', 'ticketing', 'customer service'],
        ],
        'heavy_spreadsheets' => [
            'id' => 'heavy_spreadsheets',
            'label' => 'BI, SQL & Large Datasets',
            'category' => 'Analytics',
            'apps' => 'Power BI, Tableau, Excel Macros, SQL',
            'min_cpu_tier' => 'mid',
            'min_ram_gb' => 16,
            'min_storage_gb' => 512,
            'requires_gpu' => false,
            'min_gpu_tier' => 'none',
            'portability_required' => false,
            'weight_profile' => 'data_analyst',
            'keywords' => ['power bi', 'tableau', 'analyst', 'analytics', 'sql', 'big excel', 'large spreadsheet', 'pivot', 'macro', 'financial model', 'looker'],
        ],
        'web_app_dev' => [
            'id' => 'web_app_dev',
            'label' => 'Web & Software Development',
            'category' => 'Engineering',
            'apps' => 'VS Code, Node, PHP, Git, Local DB',
            'min_cpu_tier' => 'mid',
            'min_ram_gb' => 16,
            'min_storage_gb' => 512,
            'requires_gpu' => false,
            'min_gpu_tier' => 'none',
            'portability_required' => true,
            'weight_profile' => 'developer',
            'keywords' => ['developer', 'software engineer', 'coding', 'programming', 'vs code', 'vscode', 'react', 'laravel', 'node', 'python', 'java', 'frontend', 'backend', 'full stack', 'fullstack'],
        ],
        'docker_microservices' => [
            'id' => 'docker_microservices',
            'label' => 'Docker, VMs & Mobile Builds',
            'category' => 'Engineering',
            'apps' => 'Docker, Kubernetes, Android Studio, Xcode',
            'min_cpu_tier' => 'high',
            'min_ram_gb' => 32,
            'min_storage_gb' => 512,
            'requires_gpu' => false,
            'min_gpu_tier' => 'none',
            'portability_required' => true,
            'weight_profile' => 'developer',
            'keywords' => ['docker', 'kubernetes', 'k8s', 'microservice', 'virtual machine', 'vmware', 'android studio', 'xcode', 'jetbrains', 'intellij', 'devops', 'compiler', 'rust', 'c++'],
        ],
        'graphic_design_2d' => [
            'id' => 'graphic_design_2d',
            'label' => '2D Design & UI/UX',
            'category' => 'Creative',
            'apps' => 'Figma, Photoshop, Illustrator, Canva',
            'min_cpu_tier' => 'mid',
            'min_ram_gb' => 16,
            'min_storage_gb' => 512,
            'requires_gpu' => true,
            'min_gpu_tier' => 'integrated',
            'portability_required' => true,
            'weight_profile' => 'creative',
            'keywords' => ['figma', 'photoshop', 'illustrator', 'indesign', 'graphic design', 'ui/ux', 'ui ux', 'product designer', 'brand design'],
        ],
        'video_editing_hd' => [
            'id' => 'video_editing_hd',
            'label' => '1080p / 4K Video Editing',
            'category' => 'Creative',
            'apps' => 'Premiere Pro, DaVinci Resolve, Final Cut',
            'min_cpu_tier' => 'high',
            'min_ram_gb' => 32,
            'min_storage_gb' => 1024,
            'requires_gpu' => true,
            'min_gpu_tier' => 'dedicated-entry',
            'portability_required' => false,
            'weight_profile' => 'creative',
            'keywords' => ['video edit', 'video editor', 'premiere', 'davinci', 'final cut', 'capcut', '4k', 'color grading', 'motion graphics', 'media production'],
        ],
        'motion_3d_cad' => [
            'id' => 'motion_3d_cad',
            'label' => '3D Rendering, VFX & CAD',
            'category' => 'Creative',
            'apps' => 'Blender, After Effects, AutoCAD, SolidWorks',
            'min_cpu_tier' => 'workstation',
            'min_ram_gb' => 32,
            'min_storage_gb' => 1024,
            'requires_gpu' => true,
            'min_gpu_tier' => 'dedicated-high',
            'portability_required' => false,
            'weight_profile' => 'creative',
            'keywords' => ['blender', 'after effects', 'autocad', 'solidworks', 'revit', 'maya', 'cinema 4d', '3d render', 'vfx', 'unreal engine', 'unity', 'cad', 'architect'],
        ],
        'data_science_ml' => [
            'id' => 'data_science_ml',
            'label' => 'Data Science & Local AI/ML',
            'category' => 'Analytics',
            'apps' => 'PyTorch, CUDA, TensorFlow, Jupyter',
            'min_cpu_tier' => 'workstation',
            'min_ram_gb' => 32,
            'min_storage_gb' => 1024,
            'requires_gpu' => true,
            'min_gpu_tier' => 'dedicated-high',
            'portability_required' => false,
            'weight_profile' => 'creative',
            'keywords' => ['machine learning', 'deep learning', 'pytorch', 'tensorflow', 'cuda', 'data scientist', 'local llm', 'ai training', 'jupyter'],
        ],
        'field_mobile' => [
            'id' => 'field_mobile',
            'label' => 'Field Sales / Hybrid Mobility',
            'category' => 'Mobility',
            'apps' => 'Travel, Client Visits, Hybrid Laptop',
            'min_cpu_tier' => 'entry',
            'min_ram_gb' => 8,
            'min_storage_gb' => 256,
            'requires_gpu' => false,
            'min_gpu_tier' => 'none',
            'portability_required' => true,
            'weight_profile' => 'mobile_sales',
            'keywords' => ['travel', 'field', 'on-site', 'onsite', 'mobile', 'hybrid', 'remote', 'portable', 'laptop only', 'sales', 'executive'],
        ],
    ];

    /**
     * Return UI-ready catalog entries (omitting internal keyword arrays).
     *
     * @return array<int, array<string, mixed>>
     */
    public function catalog(): array
    {
        return array_values(array_map(function (array $item): array {
            unset($item['keywords']);

            return $item;
        }, self::CATALOG));
    }

    /**
     * Return valid workload tag identifiers.
     *
     * @return array<int, string>
     */
    public function validTagIds(): array
    {
        return array_keys(self::CATALOG);
    }

    /**
     * Deterministically infer workload tags from free-form text (zero LLM calls).
     *
     * @return array<int, string>
     */
    public function inferTagsFromText(string $text): array
    {
        $normalized = strtolower(trim($text));
        if ($normalized === '') {
            return [];
        }

        $matched = [];
        foreach (self::CATALOG as $id => $entry) {
            foreach ($entry['keywords'] as $keyword) {
                if (str_contains($normalized, $keyword)) {
                    $matched[] = $id;
                    break;
                }
            }
        }

        return $matched;
    }

    /**
     * Derive deterministic hardware specifications and scoring weight profile
     * from selected workload tags and/or free-form workflow description.
     *
     * @param  array<int, string>  $workloadTags
     * @return array<string, mixed>
     */
    public function deriveRequirements(array $workloadTags = [], ?string $freeText = null): array
    {
        $validSet = array_flip(self::validTagIds());
        $resolvedTags = [];

        foreach ($workloadTags as $tag) {
            if (is_string($tag) && isset($validSet[$tag])) {
                $resolvedTags[$tag] = true;
            }
        }

        if (is_string($freeText) && trim($freeText) !== '') {
            foreach ($this->inferTagsFromText($freeText) as $inferred) {
                $resolvedTags[$inferred] = true;
            }
        }

        $tagIds = array_keys($resolvedTags);
        if (empty($tagIds)) {
            $tagIds = ['office_suite'];
        }

        $maxCpuLevel = 1;
        $maxCpuTier = 'entry';
        $maxRamGb = 8;
        $maxStorageGb = 256;
        $requiresGpu = false;
        $maxGpuLevel = 0;
        $maxGpuTier = 'none';
        $portabilityRequired = false;
        $bestWeightProfile = 'balanced';
        $bestWeightPriority = 0;
        $labels = [];

        foreach ($tagIds as $tagId) {
            $entry = self::CATALOG[$tagId];
            $labels[] = $entry['label'];

            $cpuLevel = DeviceScoringEngine::CPU_TIERS[$entry['min_cpu_tier']] ?? 1;
            if ($cpuLevel > $maxCpuLevel) {
                $maxCpuLevel = $cpuLevel;
                $maxCpuTier = $entry['min_cpu_tier'];
            }

            $maxRamGb = max($maxRamGb, (int) $entry['min_ram_gb']);
            $maxStorageGb = max($maxStorageGb, (int) $entry['min_storage_gb']);

            if ($entry['requires_gpu']) {
                $requiresGpu = true;
                $gpuLevel = DeviceScoringEngine::GPU_TIERS[$entry['min_gpu_tier']] ?? 0;
                if ($gpuLevel > $maxGpuLevel) {
                    $maxGpuLevel = $gpuLevel;
                    $maxGpuTier = $entry['min_gpu_tier'];
                }
            }

            if ($entry['portability_required']) {
                $portabilityRequired = true;
            }

            $profile = (string) $entry['weight_profile'];
            $priority = self::WEIGHT_PROFILE_PRIORITY[$profile] ?? 1;
            if ($priority > $bestWeightPriority) {
                $bestWeightPriority = $priority;
                $bestWeightProfile = $profile;
            }
        }

        // Handle explicit desk/workstation override in free text if present (e.g. "desktop only", "no laptop needed").
        if (is_string($freeText) && preg_match('/\b(desktop only|stationary|fixed desk|workstation tower)\b/i', $freeText)) {
            $portabilityRequired = false;
        }

        $reasoning = sprintf(
            'Deterministic Workload Model derived baseline from [%s]: %s CPU, %dGB RAM, %dGB storage, GPU %s, form factor %s (%s weighting).',
            implode(', ', $labels),
            ucfirst($maxCpuTier),
            $maxRamGb,
            $maxStorageGb,
            $requiresGpu ? $maxGpuTier : 'not required',
            $portabilityRequired ? 'laptop required' : 'desktop or laptop',
            str_replace('_', ' ', $bestWeightProfile)
        );

        return [
            'min_cpu_tier' => $maxCpuTier,
            'min_ram_gb' => $maxRamGb,
            'min_storage_gb' => $maxStorageGb,
            'requires_gpu' => $requiresGpu,
            'min_gpu_tier' => $requiresGpu ? $maxGpuTier : 'none',
            'portability_required' => $portabilityRequired,
            'weight_profile' => $bestWeightProfile,
            'matched_tags' => $tagIds,
            'source' => 'deterministic_workload_engine',
            'reasoning' => $reasoning,
        ];
    }

    /**
     * Build scoring requirements from a RoleProfile, attaching its workload weight profile
     * when explicit workload_tags are configured.
     *
     * @return array<string, mixed>
     */
    public function requirementsFromRoleProfile(RoleProfile $profile): array
    {
        $requirements = [
            'min_cpu_tier' => $profile->min_cpu_tier,
            'min_ram_gb' => $profile->min_ram_gb,
            'min_storage_gb' => $profile->min_storage_gb,
            'requires_gpu' => (bool) $profile->requires_gpu,
            'min_gpu_tier' => $profile->requires_gpu ? ($profile->min_gpu_tier ?? 'integrated') : 'none',
            'portability_required' => (bool) $profile->portability_required,
        ];

        $tags = is_array($profile->workload_tags) ? $profile->workload_tags : [];
        if (! empty($tags)) {
            $derived = $this->deriveRequirements($tags);
            $requirements['weight_profile'] = $derived['weight_profile'];
            $requirements['workload_tags'] = $derived['matched_tags'];
        }

        return $requirements;
    }
}
