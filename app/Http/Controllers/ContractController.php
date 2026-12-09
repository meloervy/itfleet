<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Models\Contract;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ContractController extends Controller
{
    public function index(Request $request): Response
    {
        $canViewFinancials = $request->user()?->role !== UserRole::Technician;
        $search = trim((string) $request->input('search', ''));
        $status = (string) $request->input('status', '');

        $query = Contract::query()->with(['vendor:id,name,code', 'owner:id,name']);

        if ($search !== '') {
            $query->where(function ($q) use ($search): void {
                $q->where('contract_number', 'like', "%{$search}%")
                    ->orWhere('title', 'like', "%{$search}%")
                    ->orWhereHas('vendor', fn ($vq) => $vq->where('name', 'like', "%{$search}%"));
            });
        }

        if ($status !== '') {
            $query->where('status', $status);
        }

        $contracts = $query->orderBy('end_date')->paginate(15)->withQueryString();

        if (! $canViewFinancials) {
            $contracts->getCollection()->transform(function (Contract $contract): Contract {
                $contract->annual_value = null;

                return $contract;
            });
        }

        $allActive = Contract::whereIn('status', ['active', 'expiring_soon'])->get();

        $stats = [
            'total_contracts' => Contract::count(),
            'active_contracts' => Contract::where('status', 'active')->count(),
            'expiring_soon' => $allActive->filter(fn (Contract $c) => $c->is_within_notice_window || $c->status === 'expiring_soon')->count(),
            'total_annual_value' => $canViewFinancials ? round((float) $allActive->sum('annual_value'), 2) : null,
            'financials_restricted' => ! $canViewFinancials,
        ];

        return Inertia::render('Contracts/Index', [
            'contracts' => $contracts,
            'vendors' => Vendor::orderBy('name')->get(['id', 'name', 'code']),
            'owners' => User::where('is_active', true)->orderBy('name')->get(['id', 'name']),
            'stats' => $stats,
            'filters' => [
                'search' => $search,
                'status' => $status,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'contract_number' => ['nullable', 'string', 'max:60', 'unique:contracts,contract_number'],
            'title' => ['required', 'string', 'max:180'],
            'vendor_id' => ['nullable', 'integer', 'exists:vendors,id'],
            'contract_type' => ['required', Rule::in(Contract::TYPES)],
            'status' => ['required', Rule::in(Contract::STATUSES)],
            'start_date' => ['required', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'notice_days' => ['required', 'integer', 'min:0', 'max:365'],
            'auto_renew' => ['boolean'],
            'annual_value' => ['required', 'numeric', 'min:0'],
            'owner_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        if (empty($validated['contract_number'])) {
            $year = now()->year;
            $seq = Contract::count() + 1;
            do {
                $candidate = sprintf('CTR-%d-%04d', $year, $seq);
                $seq++;
            } while (Contract::where('contract_number', $candidate)->exists());
            $validated['contract_number'] = $candidate;
        }

        $validated['owner_user_id'] = $validated['owner_user_id'] ?? $request->user()?->id;

        $contract = Contract::create($validated);

        return redirect()->back()->with('success', "Contract {$contract->contract_number} created.");
    }

    public function update(Request $request, Contract $contract): RedirectResponse
    {
        $validated = $request->validate([
            'contract_number' => ['required', 'string', 'max:60', Rule::unique('contracts', 'contract_number')->ignore($contract->id)],
            'title' => ['required', 'string', 'max:180'],
            'vendor_id' => ['nullable', 'integer', 'exists:vendors,id'],
            'contract_type' => ['required', Rule::in(Contract::TYPES)],
            'status' => ['required', Rule::in(Contract::STATUSES)],
            'start_date' => ['required', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'notice_days' => ['required', 'integer', 'min:0', 'max:365'],
            'auto_renew' => ['boolean'],
            'annual_value' => ['required', 'numeric', 'min:0'],
            'owner_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $contract->update($validated);

        return redirect()->back()->with('success', "Contract {$contract->contract_number} updated.");
    }

    public function destroy(Contract $contract): RedirectResponse
    {
        $number = $contract->contract_number;
        $contract->delete();

        return redirect()->back()->with('success', "Contract {$number} deleted.");
    }
}
