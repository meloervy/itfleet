<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>ITFleet ITAM - Hardware Custody Receipt</title>
    <style>
        body {
            font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
            font-size: 11px;
            color: #1e293b;
            margin: 0;
            padding: 18px 24px;
            line-height: 1.45;
        }
        .header {
            border-bottom: 2px solid #026eff;
            padding-bottom: 10px;
            margin-bottom: 16px;
        }
        .title {
            font-size: 18px;
            font-weight: bold;
            color: #0f172a;
        }
        .subtitle {
            font-size: 10px;
            color: #64748b;
            margin-top: 2px;
        }
        .meta-bar {
            width: 100%;
            margin-bottom: 16px;
            border-collapse: collapse;
            background-color: #f8fafc;
            border: 1px solid #e2e8f0;
        }
        .meta-bar td {
            padding: 8px 10px;
            font-size: 10px;
            color: #334155;
        }
        .section-title {
            font-size: 10px;
            font-weight: bold;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            color: #475569;
            border-bottom: 1px solid #cbd5e1;
            padding-bottom: 4px;
            margin: 16px 0 8px 0;
        }
        table.details-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 10px;
        }
        table.details-table td {
            padding: 6px 8px;
            border-bottom: 1px solid #e2e8f0;
            vertical-align: top;
        }
        table.details-table td.label {
            width: 30%;
            color: #64748b;
            font-weight: bold;
            font-size: 10px;
        }
        .badge {
            display: inline-block;
            padding: 2px 7px;
            border: 1px solid #cbd5e1;
            background-color: #f1f5f9;
            border-radius: 3px;
            font-size: 10px;
            margin-right: 4px;
            margin-bottom: 4px;
        }
        .notes-box {
            background-color: #f8fafc;
            border: 1px solid #e2e8f0;
            padding: 8px 10px;
            font-size: 10px;
            color: #334155;
        }
        .signatures {
            width: 100%;
            border-collapse: collapse;
            margin-top: 34px;
        }
        .signatures td {
            width: 48%;
            vertical-align: top;
            padding-right: 16px;
        }
        .sig-line {
            border-top: 1px solid #475569;
            margin-top: 34px;
            padding-top: 5px;
            font-size: 10px;
            color: #334155;
        }
        .footer {
            margin-top: 28px;
            padding-top: 8px;
            border-top: 1px solid #e2e8f0;
            font-size: 9px;
            color: #94a3b8;
            text-align: center;
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="title">Hardware Custody &amp; Handover Receipt</div>
        <div class="subtitle">ITFleet Enterprise IT Asset Management &middot; Custody Verification Record</div>
    </div>

    <table class="meta-bar">
        <tr>
            <td><strong>Receipt ID:</strong> CUST-{{ str_pad((string) $assignment->id, 6, '0', STR_PAD_LEFT) }}</td>
            <td><strong>Status:</strong> {{ $assignment->unassigned_at ? 'Returned / Closed' : 'Active Custody' }}</td>
            <td><strong>Generated:</strong> {{ $generatedAt }}</td>
        </tr>
    </table>

    <div class="section-title">Custodian Details</div>
    <table class="details-table">
        <tr>
            <td class="label">Employee Name</td>
            <td>{{ $assignment->employee?->name ?? 'Unknown Custodian' }}</td>
        </tr>
        <tr>
            <td class="label">Department</td>
            <td>{{ $assignment->employee?->department ?? '—' }}</td>
        </tr>
        <tr>
            <td class="label">Role Profile</td>
            <td>{{ $assignment->employee?->roleProfile?->name ?? 'Standard Staff' }}</td>
        </tr>
    </table>

    <div class="section-title">Hardware Asset Details</div>
    <table class="details-table">
        <tr>
            <td class="label">Asset Tag</td>
            <td><strong>{{ $assignment->device?->asset_tag ?? '—' }}</strong></td>
        </tr>
        <tr>
            <td class="label">Make &amp; Model</td>
            <td>{{ trim(($assignment->device?->brand ?? '') . ' ' . ($assignment->device?->model ?? '')) ?: '—' }}</td>
        </tr>
        <tr>
            <td class="label">Category</td>
            <td style="text-transform: capitalize;">{{ $assignment->device?->device_type ?? '—' }}</td>
        </tr>
        <tr>
            <td class="label">Serial Number</td>
            <td>{{ $assignment->device?->serial_number ?: 'Not Recorded' }}</td>
        </tr>
        <tr>
            <td class="label">Barcode / QR</td>
            <td>{{ $assignment->device?->barcode ?: 'Not Recorded' }}</td>
        </tr>
        <tr>
            <td class="label">Location</td>
            <td>{{ $assignment->device?->location ?: 'Stockroom / Direct Deployment' }}</td>
        </tr>
    </table>

    <div class="section-title">Custody &amp; Condition Terms</div>
    <table class="details-table">
        <tr>
            <td class="label">Checked Out Date</td>
            <td>{{ $assignment->assigned_at?->format('M j, Y g:i A') ?? '—' }}</td>
        </tr>
        <tr>
            <td class="label">Issued By</td>
            <td>{{ $assignment->checkedOutBy?->name ?? 'IT Support Administrator' }}</td>
        </tr>
        <tr>
            <td class="label">Handover Condition</td>
            <td style="text-transform: capitalize;">{{ str_replace('_', ' ', (string) ($assignment->checkout_condition ?? $assignment->device?->condition ?? 'good')) }}</td>
        </tr>
        <tr>
            <td class="label">Loaner Return Due</td>
            <td>{{ $assignment->expected_return_at ? $assignment->expected_return_at->format('M j, Y') : 'Standard Deployment (No Fixed Due Date)' }}</td>
        </tr>
        @if($assignment->unassigned_at)
            <tr>
                <td class="label">Returned Date</td>
                <td>{{ $assignment->unassigned_at->format('M j, Y g:i A') }}</td>
            </tr>
            <tr>
                <td class="label">Checked In By</td>
                <td>{{ $assignment->checkedInBy?->name ?? 'IT Support Administrator' }}</td>
            </tr>
            <tr>
                <td class="label">Return Condition</td>
                <td style="text-transform: capitalize;">{{ str_replace('_', ' ', (string) ($assignment->checkin_condition ?? '—')) }}</td>
            </tr>
        @endif
    </table>

    <div class="section-title">Included Accessories Checklist</div>
    <div>
        @if(!empty($assignment->accessories))
            @foreach($assignment->accessories as $acc)
                <span class="badge">&#10003; {{ $acc }}</span>
            @endforeach
        @else
            <span style="color: #64748b; font-size: 10px;">No peripheral accessories recorded with this handover.</span>
        @endif
    </div>

    @if($assignment->checkout_notes || $assignment->checkin_notes)
        <div class="section-title">Handoff &amp; Inspection Notes</div>
        <div class="notes-box">
            @if($assignment->checkout_notes)
                <div><strong>Checkout:</strong> {{ $assignment->checkout_notes }}</div>
            @endif
            @if($assignment->checkin_notes)
                <div style="margin-top: 4px;"><strong>Check-In:</strong> {{ $assignment->checkin_notes }}</div>
            @endif
        </div>
    @endif

    <table class="signatures">
        <tr>
            <td>
                <div class="sig-line">
                    <strong>Custodian Acknowledgement Signature &amp; Date</strong><br>
                    {{ $assignment->employee?->name ?? 'Employee' }}
                </div>
            </td>
            <td>
                <div class="sig-line">
                    <strong>IT Support / Issuer Signature &amp; Date</strong><br>
                    {{ $assignment->checkedOutBy?->name ?? 'IT Support' }}
                </div>
            </td>
        </tr>
    </table>

    <div class="footer">
        ITFleet Enterprise IT Asset Management &middot; Custody Receipt #CUST-{{ str_pad((string) $assignment->id, 6, '0', STR_PAD_LEFT) }}
    </div>
</body>
</html>
